// Liquid: silk ribbons, from the bass at the bottom to the voice at the top. Swells enter on the left and roll along them,
// and are the biggest movement here. Drums are gentler, and spread out from the middle: a kick makes the lower ribbons
// billow, and a snare sends a white shimmer along the upper ones.
import { channels, clamp, mix, smoothstep, wipe } from './shapes.js';

const BANDS_OF = [[4, 5], [3, 4], [2, 3], [1, 2], [0, 1]]; // what each ribbon follows, from the top one down
const DRUM_OF = ['snare', 'snare', null, 'kick', 'kick'];
const STRANDS = 22;
const POINTS = 96; // enough for the shimmer to be a curve
const STOPS = 24;
const CROSSING = 1.6; // seconds for a swell to cross the screen

// Seconds before a drum is heard that it starts to show, so that it can ease in and still be on time.
// A kick moves the ribbons much further than a snare, so it needs longer to do it smoothly.
const EARLY = { kick: 0.17, snare: 0.09 };
const LASTS = 1.05; // seconds for a drum to fade away
const SPEED = 0.5; // screens a second
const WIDE = { kick: 0.13, snare: 0.1 }; // how much of the screen a drum covers

const gently = (share) => smoothstep(clamp(share));
const bump = (distance, wide) => Math.exp(-((distance / wide) ** 2));

// How strongly a drum is felt at a place across the screen, from 0 to 1.
const feel = (hits, kind, time, x) => clamp(hits.reduce((sum, hit) => {
  if (hit.kind !== kind) return sum;
  const age = time - hit.time;
  const strength = mix(0.6, 1, hit.strength) * gently((age + EARLY[kind]) / EARLY[kind]) * (1 - gently(age / LASTS));
  const spread = Math.max(0, age) * SPEED;
  const [left, right] = [bump(x - 0.5 + spread, WIDE[kind]), bump(x - 0.5 - spread, WIDE[kind])];
  return sum + strength * (left + right - left * right);
}, 0));

export const createRibbons = () => (context, moment) => {
  const { width, height, song, time, colours } = moment;
  wipe(context, moment);
  const { travel, energy } = song.at(time);
  const heard = Array.from({ length: POINTS + 1 }, (_, point) => song.at(time - (point / POINTS) * CROSSING).swells);
  const hits = song.hits(time - LASTS, time + EARLY.kick);
  const flow = travel * 0.55;
  // On an upright phone the ribbons keep their shape, rather than stretching into spikes.
  const tall = Math.min(height, width * 0.75);
  const shades = [colours.deep, colours.hot, colours.bright].map(channels);
  const light = { kick: channels(colours.bright), snare: channels(colours.ink) };

  context.globalCompositeOperation = 'lighter';
  context.lineJoin = 'round';
  context.lineWidth = Math.max(1, Math.min(width, height) / 300);

  BANDS_OF.forEach(([low, high], ribbon) => {
    const place = ribbon / (BANDS_OF.length - 1);
    const middle = height / 2 + mix(-0.17, 0.17, place) * Math.min(height, width * 1.4);
    const drum = DRUM_OF[ribbon];
    const spine = heard.map((swells, point) => {
      const x = point / POINTS;
      const swell = gently(((swells[low] + swells[high]) / 2 - 0.2) / 0.7);
      const wave = Math.sin(x * mix(4.2, 6.4, place) - flow * mix(0.9, 1.3, place) + ribbon * 1.9)
        + 0.45 * Math.sin(x * 9.1 - flow * 1.7 + ribbon * 4.1);
      const twist = Math.sin(x * mix(3.1, 5.2, 1 - place) - flow * 0.8 + ribbon * 2.7);
      const felt = drum ? feel(hits, drum, time, x) : 0;
      // Fades out where the ribbon turns over, so that billowing never tears it.
      const billow = drum === 'kick' ? felt * 0.15 * Math.sign(twist) * (1 - Math.exp(-Math.abs(twist) * 5)) : 0;
      return {
        x,
        y: middle + wave * tall * (0.04 + 0.095 * swell),
        half: tall * (twist * (0.012 + 0.15 * swell) + billow),
        shimmer: drum === 'snare' ? felt * tall * 0.02 : 0,
        felt,
      };
    });

    const silk = context.createLinearGradient(0, 0, width, 0);
    for (let stop = 0; stop <= STOPS; stop += 1) {
      const { x, felt } = spine[(stop * POINTS) / STOPS];
      const colour = shades[ribbon % 3].map((value, channel) => Math.round(drum ? mix(value, light[drum][channel], felt * 0.8) : value));
      silk.addColorStop(x, `rgba(${colour.join(', ')}, ${mix(0.5, 1, felt).toFixed(3)})`);
    }
    context.strokeStyle = silk;

    for (let strand = 0; strand < STRANDS; strand += 1) {
      const side = (strand / (STRANDS - 1)) * 2 - 1;
      context.globalAlpha = mix(0.2, 0.75, Math.abs(side) ** 4) * mix(0.5, 1, energy);
      context.beginPath();
      spine.forEach(({ x, y, half, shimmer }, point) => {
        const down = y + half * side + shimmer * Math.sin(x * 70 - time * 20 + strand * 0.25);
        if (point) context.lineTo(x * width, down);
        else context.moveTo(x * width, down);
      });
      context.stroke();
    }
  });
  context.globalCompositeOperation = 'source-over';
  context.globalAlpha = 1;
};
