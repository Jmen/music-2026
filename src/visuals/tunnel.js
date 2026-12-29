// Drum and bass: racing down a tunnel of pads, with the drums coming towards you like the notes of a rhythm game.
// Kicks are yellow pads in the left of the two middle lanes of the floor, and snares white ones in the right. Each reaches
// the racer's nose at the moment it is heard, flares up, and fades as the racer passes over it.
// The bass lights the walls and the racer's engines. The tunnel itself only ever curves slowly: moving it on each hit
// looks like a jolt.
// The gaps between the pads glow along with them, because bright pads and dark gaps rushing past would flash
// too fast to be safe.
import { drawRacer } from './racer.js';
import { clamp, mix, seeThrough, smoothstep, wipe } from './shapes.js';

const DEPTH = 4.2;
const SPACING = 0.5;
const NARROWS = 4.6;
const BEHIND = -0.13;
const GAP = 0.07; // between one pad and the next, as a share of a pad
const FADES = 0.38; // seconds for a drum that has been heard to disappear
const LANE = 0.5; // how wide each of the floor's four lanes is
const HEARD = 0.28; // how far ahead a drum is when it is heard
const RACER = 0.08; // how far ahead the racer's tail is
const HOVERS = 0.12; // how far above the floor it is
const HORIZON = 0.37; // how far down the screen the end of the tunnel is
const CAMERA = 0.4; // how far above the middle of the tunnel you are, to see more of the road

// Where each wall pad sits, from one corner to the next, and the band that lights it.
const share = (bands, side) => bands.map((band, index) => ({ band, ends: [index, index + 1].map((edge) => side((edge / bands.length) * 2 - 1)) }));
const WALLS = [
  ...share([7, 6, 5, 6, 7], (along) => [along, -1]),
  ...share([4, 3, 2], (along) => [1, along]),
  ...share([4, 3, 2], (along) => [-1, along]),
  ...share([1, 0, 0, 1], (along) => [along, 1]),
];
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const LANES = { kick: [-LANE, 0], snare: [0, LANE] };

const howMuchBass = ({ swells }) => clamp(((swells[0] + swells[1] + swells[2]) / 3 - 0.3) * 1.8);
const sizeAt = (distance) => 1 / (1 + distance * NARROWS);

export const createTunnel = () => (context, moment) => {
  const { width, height, song, time, colours } = moment;
  wipe(context, moment);
  const now = song.at(time);
  const { travel } = now;

  const point = ([x, y], distance) => {
    const size = sizeAt(distance);
    const away = clamp(distance / DEPTH);
    const roll = 0.1 * Math.sin((travel + distance) * 0.31) + distance * 0.05 * Math.sin(travel * 0.23);
    const centreX = width * (0.5 + 0.13 * away * Math.sin((travel + distance) * 0.36));
    const centreY = height * (HORIZON + 0.13 * away * Math.cos((travel + distance) * 0.29));
    const across = x * width * 0.54 * size;
    const down = (y + CAMERA) * height * 0.54 * size;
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

  const pad = ([[startX, startY], [endX, endY]], near, far, gap = 0) => {
    const start = [mix(startX, endX, gap), mix(startY, endY, gap)];
    const end = [mix(startX, endX, 1 - gap), mix(startY, endY, 1 - gap)];
    return [[start, near], [end, near], [end, far], [start, far]];
  };

  // As long as it needs to be to look square, lying on the floor, whatever the shape of the screen.
  const size = sizeAt(HEARD);
  const deep = Math.min(size * 0.4, (LANE * width * size * 0.55) / (height * (1 + CAMERA)));
  const long = (1 / (size - deep) - 1) / NARROWS - HEARD;
  const light = ({ kind, strength, distance, far }, opacity) => {
    if (far <= BEHIND) return;
    const lane = LANES[kind].map((x) => [x, 1]);
    fill(pad(lane, Math.max(BEHIND, distance), far, GAP), kind === 'kick' ? colours.hot : colours.ink, mix(0.65, 1, strength) * opacity);
  };

  const drawWalls = (ring) => {
    const distance = ring * SPACING - travel;
    const near = Math.max(BEHIND, distance);
    const far = distance + SPACING * 0.92;
    if (far <= near) return;
    const there = song.at(song.timeAt(ring * SPACING));
    const haze = clamp(1 - far / DEPTH);
    const loud = howMuchBass(there);
    // Solid, so that a bend hides what is round it.
    CORNERS.forEach((corner, index) => {
      fill(pad([corner, CORNERS[(index + 1) % 4]], near, distance + SPACING * 1.01), colours.page, 1);
    });
    WALLS.forEach(({ ends, band }) => {
      const swell = there.swells[band];
      const light = mix(0.35, 1, swell) * loud;
      fill(pad(ends, near, distance + SPACING * 1.01), colours.deep, 0.6 * light * haze);
      fill(pad(ends, near, far, GAP), colours.pad, 0.5 * (1 - loud) * haze);
      fill(pad(ends, near, far, GAP), colours.deep, 0.42 * mix(0.2, 1, light) * swell * haze);
    });
  };

  // In a fast roll each drum stops short of the next one in its lane, so that they stay apart.
  const drums = song.hits(time - FADES, song.timeAt(travel + DEPTH - HEARD))
    .map((drum) => ({ ...drum, distance: HEARD + song.at(drum.time).travel - travel }))
    .map((drum, index, all) => {
      const next = all.slice(index + 1).find(({ kind }) => kind === drum.kind);
      return { ...drum, far: drum.distance + Math.min(long, next ? (next.distance - drum.distance) * 0.8 : long) };
    }).reverse();
  const isHeard = (drum) => drum.time <= time;

  // The furthest first, so that nearer things cover it.
  const nearest = Math.floor((travel + BEHIND) / SPACING);
  for (let ring = Math.floor((travel + DEPTH) / SPACING); ring >= nearest; ring -= 1) {
    drawWalls(ring);
    drums.filter((drum) => !isHeard(drum) && Math.floor((travel + drum.distance) / SPACING) === ring)
      .forEach((drum) => light(drum, 0.62 * clamp((1 - drum.distance / DEPTH) * 1.8)));
  }
  drums.filter(isHeard).forEach((drum) => light(drum, 1 - smoothstep(clamp((time - drum.time) / FADES))));

  // A light at the far end that grows when a drop is on its way.
  const glow = Math.min(width, height) * 0.17 * clamp(now.build * 2.8 - 0.25);
  if (glow > 1) {
    const [x, y] = point([0, 0], DEPTH * 0.8);
    const ahead = context.createRadialGradient(x, y, 0, x, y, glow);
    ahead.addColorStop(0, colours.bright);
    ahead.addColorStop(1, seeThrough(colours.bright, 0));
    context.globalAlpha = 0.9;
    context.fillStyle = ahead;
    context.fillRect(x - glow, y - glow, glow * 2, glow * 2);
  }

  const unit = Math.min(width * 0.36, height * 0.6);
  const length = (0.36 * unit) / height; // shorter on a tall screen, which would stretch it
  const curve = Math.cos(travel * 0.36);
  drawRacer(context, {
    place: ([across, up, ahead]) => {
      const distance = RACER + ahead * length;
      const [x, y] = point([curve * 0.05, 1], distance);
      return [x + across * unit * sizeAt(distance), y - (up + HOVERS) * unit * sizeAt(distance)];
    },
    size: unit * sizeAt(RACER),
    floor: HOVERS,
    lean: curve * 0.16,
    power: howMuchBass(now),
    colours,
  });
  context.globalAlpha = 1;
};
