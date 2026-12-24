// Drum and bass: flying down a tunnel of pads that light up with the drums.
// A kick lights the pads across the floor yellow, and a snare lights the ones up both sides white. Each one can be seen
// approaching, lands at the edge of the screen at the moment it is heard, and fades.
// The bass lights the walls. The tunnel itself only ever curves slowly: moving it on each hit looks like a jolt.
// The gaps between the wall pads glow along with them, because bright pads and dark gaps rushing past would flash
// too fast to be safe.
import { clamp, mix, seeThrough, smoothstep, wipe } from './shapes.js';

const DEPTH = 4.2;
const SPACING = 0.5;
const NARROWS = 4.6;
const BEHIND = -0.13;
const GAP = 0.07; // between one pad and the next, as a share of a pad
const FADES = 0.38; // seconds for a drum that has landed to disappear

// Where each wall pad sits around the edge, from 0 to 4 clockwise from the top left, and the band that lights it.
const WALLS = [
  ...[7, 6, 5, 6, 7].map((band, index) => ({ band, from: index / 5, to: (index + 1) / 5 })),
  ...[4, 3, 2].map((band, index) => ({ band, from: 1 + index / 3, to: 1 + (index + 1) / 3 })),
  ...[1, 0, 0, 0, 1].map((band, index) => ({ band, from: 2 + index / 5, to: 2 + (index + 1) / 5 })),
  ...[2, 3, 4].map((band, index) => ({ band, from: 3 + index / 3, to: 3 + (index + 1) / 3 })),
];
const FLOOR = 2;
const isLitBy = (kind, { from }) => (kind === 'kick' ? Math.floor(from) === FLOOR : Math.floor(from) % 2 === 1);

const edge = (position) => {
  const side = Math.floor(position) % 4;
  const share = (position - Math.floor(position)) * 2 - 1;
  return [[share, -1], [1, share], [-share, 1], [-1, -share]][side];
};

const howMuchBass = ({ swells }) => clamp(((swells[0] + swells[1] + swells[2]) / 3 - 0.3) * 1.8);
const howBright = ({ strength }) => mix(0.65, 1, strength);
// How far along the tunnel a drum lights. Rows are long in the distance, to be seen coming, and short up close,
// where a snare would otherwise light more than a quarter of the screen at once.
const howLong = (distance) => mix(0.08, 0.24, clamp(distance / 1.4));

export const createTunnel = () => (context, moment) => {
  const { width, height, song, time, colours } = moment;
  wipe(context, moment);
  const now = song.at(time);
  const { travel } = now;

  const point = ([x, y], distance) => {
    const size = 1 / (1 + distance * NARROWS);
    const away = clamp(distance / DEPTH);
    const roll = 0.1 * Math.sin((travel + distance) * 0.31) + distance * 0.05 * Math.sin(travel * 0.23);
    const centreX = width * (0.5 + 0.13 * away * Math.sin((travel + distance) * 0.36));
    const centreY = height * (0.5 + 0.13 * away * Math.cos((travel + distance) * 0.29));
    const across = x * width * 0.54 * size;
    const down = y * height * 0.54 * size;
    return [centreX + across * Math.cos(roll) - down * Math.sin(roll), centreY + across * Math.sin(roll) + down * Math.cos(roll)];
  };
  const fill = (corners, colour, opacity) => {
    context.beginPath();
    corners.forEach(([place, distance], index) => {
      const [x, y] = point(place, distance);
      if (index) context.lineTo(x, y);
      else context.moveTo(x, y);
    });
    context.closePath();
    context.globalAlpha = clamp(opacity);
    context.fillStyle = colour;
    context.fill();
  };

  const pad = ({ from, to }, near, far, gap = 0) => {
    const [start, end] = [edge(from + gap * (to - from)), edge(to - gap * (to - from) - 1e-6)];
    return [[start, near], [end, near], [end, far], [start, far]];
  };

  const drawWalls = (ring) => {
    const distance = ring * SPACING - travel;
    const near = Math.max(BEHIND, distance);
    const far = distance + SPACING * 0.92;
    if (far <= near) return;
    const there = song.at(song.timeAt(ring * SPACING));
    const haze = clamp(1 - far / DEPTH);
    const loud = howMuchBass(there);
    WALLS.forEach((wall) => {
      const swell = there.swells[wall.band];
      const light = mix(0.35, 1, swell) * loud;
      fill(pad(wall, near, distance + SPACING * 1.01), colours.deep, 0.6 * light * haze);
      fill(pad(wall, near, far, GAP), colours.pad, 0.5 * (1 - loud) * haze);
      fill(pad(wall, near, far, GAP), colours.deep, 0.42 * mix(0.2, 1, light) * swell * haze);
    });
  };

  const lightPads = (drum, distance, opacity) => WALLS.filter((wall) => isLitBy(drum.kind, wall)).forEach((wall) => {
    fill(pad(wall, distance, distance + howLong(distance), GAP), drum.kind === 'kick' ? colours.hot : colours.ink, howBright(drum) * opacity);
  });

  // Everything further than a drum is drawn before it, so that nearer things cover it.
  const drums = song.hits(time + 1e-6, song.timeAt(travel + DEPTH))
    .map((hit) => ({ ...hit, distance: song.at(hit.time).travel - travel })).reverse();
  const nearest = Math.floor((travel + BEHIND) / SPACING);
  for (let ring = Math.floor((travel + DEPTH) / SPACING); ring >= nearest; ring -= 1) {
    drawWalls(ring);
    drums.filter(({ distance }) => Math.floor((travel + distance) / SPACING) === ring).forEach((drum) => {
      lightPads(drum, drum.distance, clamp((1 - drum.distance / DEPTH) * 1.8));
    });
  }
  // A drum that has just landed fades where it is.
  song.hits(time - FADES, time + 1e-6).forEach((drum) => {
    lightPads(drum, 0, 1 - smoothstep(clamp((time - drum.time) / FADES)));
  });

  // A light at the far end that grows when a drop is on its way.
  const glow = Math.min(width, height) * 0.17 * clamp(now.build * 2.8 - 0.25);
  if (glow > 1) {
    const [x, y] = point([0, 0], DEPTH * 0.8);
    const light = context.createRadialGradient(x, y, 0, x, y, glow);
    light.addColorStop(0, colours.bright);
    light.addColorStop(1, seeThrough(colours.bright, 0));
    context.globalAlpha = 0.9;
    context.fillStyle = light;
    context.fillRect(x - glow, y - glow, glow * 2, glow * 2);
  }
  context.globalAlpha = 1;
};
