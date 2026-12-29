// A small racer seen from behind, hovering over the track: a long arrowhead, with a hull sloping down to each side of a
// narrow body. It is a handful of flat faces, given as [across, up, ahead].
// It leans into the slow curves of the tunnel, and the flames from its engines grow with the bass. It never moves on a drum.
import { channels, clamp, mix, seeThrough } from './shapes.js';

const NOSE = [0, 0.04, 1];
const ROOF = [0, 0.21, 0.34];
const TAIL = [0, 0.17, 0.04];
const WINDSCREEN = [0, 0.14, 0.66];
const WINDOW = [0.05, 0.16, 0.42];
const right = {
  shoulder: [0.08, 0.13, 0.02], ridge: [0.15, 0.15, 0], tip: [0.42, -0.04, -0.1], hip: [0.13, 0, 0],
  stripe: [0.075, 0.095, 0.5], edge: [0.22, -0.002, 0.42], // where the coloured end of each hull starts
};
const mirror = ([across, up, ahead]) => [-across, up, ahead];
const left = Object.fromEntries(Object.entries(right).map(([name, corner]) => [name, mirror(corner)]));

// Furthest away first. The number is how light the face is, from the panel colour to white, or to yellow if it is painted.
const FACES = [
  { corners: [left.shoulder, TAIL, right.shoulder, right.hip, left.hip], light: 0.05 },
  ...[left, right].flatMap(({ shoulder, ridge, tip, hip, stripe, edge }, side) => [
    { corners: [ridge, tip, hip], light: 0.16 },
    { corners: [NOSE, shoulder, ridge], light: side ? 0.3 : 0.38 },
    { corners: [NOSE, ROOF, TAIL, shoulder], light: side ? 0.72 : 0.86 },
    { corners: [NOSE, stripe, edge], light: side ? 0.86 : 1 },
    { corners: [stripe, ridge, tip, edge], light: side ? 0.62 : 0.8, isPainted: true },
  ]),
  { corners: [mirror(WINDOW), WINDSCREEN, WINDOW, ROOF], light: 0.06 },
];
const ENGINES = [-0.12, 0.12];
const OUTLINE = [NOSE, right.tip, right.hip, left.hip, left.tip];

const blend = (from, to, share) => {
  const [a, b] = [channels(from), channels(to)];
  return `rgb(${a.map((value, index) => Math.round(mix(value, b[index], share))).join(', ')})`;
};

// `place` gives where a point is on the screen, `size` how many pixels one unit is at the racer's tail, and `floor` how far
// below the racer the track is.
export const drawRacer = (context, { place, size, floor, lean, power, colours }) => {
  const at = ([across, up, ahead]) => place([across * Math.cos(lean) - up * Math.sin(lean), up * Math.cos(lean) + across * Math.sin(lean), ahead]);
  const fill = (points, colour) => {
    context.beginPath();
    points.forEach(([x, y], index) => (index ? context.lineTo(x, y) : context.moveTo(x, y)));
    context.closePath();
    context.fillStyle = colour;
    context.fill();
  };

  // Its shadow keeps it apart from the pads that light up under it.
  context.globalAlpha = 0.55;
  fill(OUTLINE.map(([across, , ahead]) => place([across * 1.08, -floor, ahead])), colours.page);
  context.globalAlpha = 1;

  FACES.forEach(({ corners, light, isPainted }) => {
    fill(corners.map(at), blend(colours.panel, isPainted ? colours.hot : colours.ink, light));
  });

  ENGINES.forEach((across) => {
    const [x, y] = at([across, 0.05, -0.02]);
    const [endX, endY] = at([across * 1.1, 0.02, -mix(0.12, 0.42, clamp(power))]);
    const wide = size * 0.035;
    const flame = context.createLinearGradient(x, y, endX, endY);
    flame.addColorStop(0, colours.ink);
    flame.addColorStop(0.25, colours.bright);
    flame.addColorStop(1, seeThrough(colours.deep, 0));
    fill([[x - wide, y], [x + wide, y], [endX, endY]], flame);
  });
};
