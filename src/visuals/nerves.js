// Neuro: a web of nerves. A kick fires outwards from the middle, a snare fires inwards from the edge,
// and the bass makes the whole web swell and bend.
import { clamp, mix, passing, TURN, wipe } from './shapes.js';

const NERVES = 64;
const EARLY = 0.08;
const LASTS = { kick: 0.85, snare: 0.7 };

const near = (distance, wide) => Math.exp(-((distance / wide) ** 2));

// Places in a circle of radius 1, none too close together, each joined to its nearest three.
const chance = (a, b) => {
  const value = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return value - Math.floor(value);
};
const nerves = [[0, 0]];
for (let attempt = 1; nerves.length < NERVES && attempt < 900; attempt += 1) {
  const angle = chance(attempt, 1) * TURN;
  const out = Math.sqrt(chance(attempt, 2));
  const place = [out * Math.cos(angle), out * Math.sin(angle)];
  if (nerves.every(([x, y]) => Math.hypot((x - place[0]) * 1.9, y - place[1]) > 0.21)) nerves.push(place);
}
const threads = [];
nerves.forEach((from, index) => {
  nerves.map((to, other) => ({ other, distance: Math.hypot((from[0] - to[0]) * 1.9, from[1] - to[1]) }))
    .filter(({ other }) => other !== index)
    .sort((a, b) => a.distance - b.distance).slice(0, 3)
    .forEach(({ other }) => {
      if (!threads.some(([a, b]) => a === other && b === index)) threads.push([index, other]);
    });
});

export const createNerves = () => (context, moment) => {
  const { width, height, song, time, colours } = moment;
  wipe(context, moment);
  const { swells, travel, energy } = song.at(time);
  const bass = (swells[0] + swells[1] + swells[2]) / 3;
  const unit = Math.min(width, height) / 200;
  const hits = song.hits(time - LASTS.kick, time + EARLY).map(({ kind, strength, time: hitTime }) => {
    const age = time - hitTime;
    const run = Math.max(0, age);
    return {
      kind,
      felt: passing(age, EARLY, LASTS[kind]) * mix(0.7, 1, strength),
      front: kind === 'kick' ? run * 1.45 : 1 - run * 1.25, // from 0 in the middle to 1 at the edge
    };
  });
  // How strongly each drum is firing at a distance from the middle.
  const firing = (out) => ['kick', 'snare'].map((kind) => clamp(hits.reduce((sum, hit) => (
    hit.kind === kind ? sum + hit.felt * near(out - hit.front, 0.17) : sum), 0)));

  const drawn = nerves.map(([x, y]) => {
    const out = Math.hypot(x, y);
    const swell = 1 + 0.17 * bass * Math.sin(out * 7 - travel * 2.2);
    const turn = 0.12 * Math.sin(travel * 0.42 + out * 3);
    return {
      fired: firing(out),
      place: [
        width / 2 + (x * Math.cos(turn) - y * Math.sin(turn) * 0.55) * width * 0.45 * swell,
        height / 2 + (y * Math.cos(turn) + x * Math.sin(turn) * 0.55) * height * 0.43 * swell,
      ],
    };
  });
  // Lays the drums over the plain colour, so that they glow and fade rather than switching on and off.
  const light = ([kick, snare], plain, paint) => [[colours.deep, plain], [colours.hot, kick], [colours.ink, snare]]
    .forEach(([colour, opacity]) => {
      if (opacity < 0.03) return;
      context.globalAlpha = clamp(opacity);
      paint(colour);
    });

  context.lineCap = 'round';
  threads.forEach(([from, to]) => {
    const [a, b] = [drawn[from], drawn[to]];
    const fired = [0, 1].map((drum) => (a.fired[drum] + b.fired[drum]) / 2);
    context.beginPath();
    context.moveTo(...a.place);
    context.lineTo(...b.place);
    context.lineWidth = unit * (0.8 + 1.8 * Math.max(...fired));
    light(fired, mix(0.22, 0.42, energy), (colour) => {
      context.strokeStyle = colour;
      context.stroke();
    });
  });
  drawn.forEach(({ place, fired }, index) => {
    const isMiddle = index === 0;
    context.beginPath();
    context.arc(...place, unit * ((isMiddle ? 4 + 3 * bass : 1.7) + 3.2 * Math.max(...fired)), 0, TURN);
    light(fired.map((value) => value * 1.4), 1, (colour) => {
      context.fillStyle = colour;
      context.fill();
    });
  });
  context.globalAlpha = 1;
};
