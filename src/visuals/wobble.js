// Dubstep: one heavy pad that the bass bends out of shape. Every bend rolls outwards, like air off a speaker.
import { clamp, mix, TURN, wipe } from './shapes.js';

const POINTS = 140;
const WAVES = 15;
const APART = 0.055; // seconds between one wave and the next

// One moment, with how suddenly the low and the sharp sounds arrived. Dubstep growls and stabs count as much as its drums.
const feel = (song, time) => {
  const now = song.at(time);
  const jump = (bands, since) => {
    const { levels } = song.at(time - since);
    return bands.reduce((sum, band) => sum + now.levels[band] - levels[band], 0) / bands.length;
  };
  return { ...now, push: Math.max(now.kick, clamp(1.2 * jump([0, 1], 0.13))), stab: clamp(2 * jump([3, 4, 5], 0.1)) };
};

const outline = (context, { width, height, centre, size }, { levels, swells, push, stab, travel, build }) => {
  // The wobble is how far the low end is from its own average: the part of the bass that moves.
  const wobble = (levels[1] - swells[1]) + (levels[2] - swells[2]);
  const growl = levels[3] * 0.6 + levels[4] * 0.4;
  const radius = Math.min(width, height) * 0.27 * size * (0.74 + 0.3 * swells[0] + 0.16 * push - 0.3 * clamp(build * 1.5));
  const lean = wobble * 0.6 + 0.16 * Math.sin(travel * 0.9);
  const turn = 0.16 * Math.sin(travel * 0.37);

  context.beginPath();
  for (let index = 0; index < POINTS; index += 1) {
    const angle = (index / POINTS) * TURN;
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const pad = 1 / (cosine ** 6 + sine ** 6) ** (1 / 6); // a square with rounded corners
    const bend = 1
      + 0.2 * growl * Math.sin(angle * 2 + travel * 0.9)
      + 0.15 * growl * Math.sin(angle * 3 - travel * 1.3)
      + 0.07 * stab * Math.sin(angle * 8 + travel * 3.2);
    const x = cosine * pad * bend * (1 + 0.22 * wobble);
    const y = sine * pad * bend * (1 - 0.22 * wobble);
    const leaning = x + lean * Math.sin(y * 1.9);
    const placeX = centre[0] + radius * (leaning * Math.cos(turn) - y * Math.sin(turn));
    const placeY = centre[1] + radius * (leaning * Math.sin(turn) + y * Math.cos(turn));
    if (index) context.lineTo(placeX, placeY);
    else context.moveTo(placeX, placeY);
  }
  context.closePath();
};

export const createWobble = () => (context, moment) => {
  const { width, height, song, time, colours } = moment;
  wipe(context, moment);
  const centre = [width / 2, height / 2];
  const reach = Math.hypot(width, height) / Math.min(width, height) / 0.62;

  context.lineJoin = 'round';
  for (let wave = WAVES; wave > 0; wave -= 1) {
    const share = wave / WAVES;
    const then = feel(song, time - wave * APART);
    outline(context, { width, height, centre, size: mix(1.08, reach, share ** 1.35) }, then);
    context.globalAlpha = (1 - share) ** 1.2 * mix(0.12, 0.85, (then.levels[0] + then.levels[1]) / 2);
    context.strokeStyle = colours.deep;
    context.lineWidth = Math.min(width, height) * mix(0.012, 0.004, share) * (0.6 + 1.4 * then.levels[1]);
    context.stroke();
  }

  const now = feel(song, time);
  outline(context, { width, height, centre, size: 1 }, now);
  context.globalAlpha = 1;
  context.fillStyle = colours.hot;
  context.fill();
  // Grooves inside the pad, each a little further behind the beat.
  context.save();
  context.clip();
  [0.74, 0.5, 0.27].forEach((size, index) => {
    outline(context, { width, height, centre, size }, feel(song, time - (index + 1) * 0.035));
    context.globalAlpha = 0.85;
    context.strokeStyle = colours.page;
    context.lineWidth = Math.min(width, height) * (0.006 + 0.016 * now.levels[2 + index]);
    context.stroke();
  });
  context.restore();
  context.globalAlpha = 1;
};
