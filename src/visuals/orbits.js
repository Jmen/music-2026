// Minimal: a solar system. Each orbit glows with its own part of the sound, from the bass near the sun to the hi-hats at
// the edge. The sun swells with the bass and on each kick, and a snare lights the planets white, with a trail behind them.
import { clamp, mix, passing, TURN, wipe } from './shapes.js';

const PLANETS = [
  { size: 1.8, start: 0 }, { size: 2.6, start: 2.4 }, { size: 2.9, start: 4.8 }, { size: 2.2, start: 7.2 },
  { size: 5.2, start: 9.6 }, { size: 4.4, start: 12, ringed: true }, { size: 3.2, start: 14.4 },
];
const NEAREST = 38;
const APART = 24.5;
const EARLY = 0.1;
const LASTS = { kick: 0.55, snare: 0.65 };

export const createOrbits = () => (context, moment) => {
  const { width, height, song, time, colours } = moment;
  wipe(context, moment);
  const { swells, travel } = song.at(time);
  const felt = (kind) => clamp(song.hits(time - LASTS[kind], time + EARLY).filter((hit) => hit.kind === kind)
    .reduce((sum, hit) => sum + passing(time - hit.time, EARLY, LASTS[kind]) * mix(0.6, 1, hit.strength), 0));
  const [kick, snare] = [felt('kick'), felt('snare')];

  // The orbits lie flat across a wide stage, and stand up on an upright phone.
  const across = (width * 0.47) / (NEAREST + APART * (PLANETS.length - 1));
  const down = (height * 0.45) / (NEAREST + APART * (PLANETS.length - 1));
  const unit = Math.min(width, height) / 200;
  const [x, y] = [width / 2, height / 2];

  const draw = (colour, opacity, thick) => {
    context.globalAlpha = clamp(opacity);
    context.strokeStyle = colour;
    context.lineWidth = thick * unit;
    context.stroke();
  };
  const disc = (left, top, radius, colour, opacity = 1) => {
    context.globalAlpha = clamp(opacity);
    context.fillStyle = colour;
    context.beginPath();
    context.arc(left, top, radius * unit, 0, TURN);
    context.fill();
  };

  context.lineCap = 'round';
  PLANETS.forEach(({ size, start, ringed }, index) => {
    const orbit = NEAREST + APART * index;
    const [wide, tall] = [orbit * across, orbit * down];
    const angle = start + travel * 1.9 * (NEAREST / orbit) ** 1.3; // the outer planets take longer, as real ones do
    const [left, top] = [x + wide * Math.cos(angle), y + tall * Math.sin(angle)];
    const sound = swells[index];

    context.beginPath();
    context.ellipse(x, y, wide, tall, 0, 0, TURN);
    draw(colours.deep, 0.16 + 0.7 * sound ** 1.5, 0.7 + 1.5 * sound ** 2);
    if (snare > 0.02) {
      context.beginPath();
      context.ellipse(x, y, wide, tall, 0, angle - (0.25 + 0.75 * snare), angle);
      draw(colours.ink, snare * 0.95, 1.6);
    }
    const planet = size + 0.8 * sound + 1.1 * snare;
    if (ringed) {
      context.beginPath();
      context.ellipse(left, top, planet * 2 * unit, planet * 0.75 * unit, -0.35, 0, TURN);
      draw(snare > 0.4 ? colours.ink : colours.hot, 0.85, 1);
    }
    disc(left, top, planet, colours.hot);
    if (snare > 0.02) disc(left, top, planet, colours.ink, snare * 1.4);
  });
  disc(x, y, 6 + 5 * (swells[0] + swells[1]) / 2 + 7.5 * kick, colours.hot);
  context.globalAlpha = 1;
};
