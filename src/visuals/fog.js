// Ambient: a low sun behind drifting fog. It follows how the track swells, and never reacts to a single beat.
import { channels, clamp, mix, scatter, smoothstep, wipe } from './shapes.js';

const DOTS = 6400; // drawn small and stretched, because fog has no sharp edges and this keeps phones cool

const TILE = 256;
const grid = Float32Array.from({ length: TILE * TILE }, (_, index) => scatter(index % TILE, Math.floor(index / TILE)));

const noise = (x, y, layer) => {
  const column = Math.floor(x);
  const row = Math.floor(y);
  const across = smoothstep(x - column);
  const left = (column + layer * 57) & (TILE - 1);
  const right = (left + 1) & (TILE - 1);
  const above = (row & (TILE - 1)) * TILE;
  const below = ((row + 1) & (TILE - 1)) * TILE;
  const high = grid[above + left] + (grid[above + right] - grid[above + left]) * across;
  const low = grid[below + left] + (grid[below + right] - grid[below + left]) * across;
  return high + (low - high) * smoothstep(y - row);
};

// Layers of finer and finer noise. Each is turned, so that the grid underneath never shows.
const mist = (x, y, layer, octaves) => {
  let total = 0;
  let share = 0.54;
  for (let octave = 0; octave < octaves; octave += 1) {
    total += share * noise(x, y, layer + octave);
    [x, y] = [x * 1.62 - y * 1.18 + 7.3, x * 1.18 + y * 1.62 + 3.1];
    share *= 0.5;
  }
  return total;
};

export const createFog = () => {
  const small = document.createElement('canvas');
  const smallContext = small.getContext('2d');

  return (context, moment) => {
    const { width, height, song, time, colours } = moment;
    const { swells, energy, travel } = song.at(time);
    const across = Math.round(Math.sqrt((DOTS * width) / height));
    const down = Math.round(DOTS / across);
    if (small.width !== across || small.height !== down) Object.assign(small, { width: across, height: down });
    const picture = smallContext.createImageData(across, down);

    const steps = [colours.page, colours.deep, colours.hot, colours.bright].map(channels);
    const low = (swells[0] + swells[1]) / 2;
    const middle = (swells[2] + swells[3] + swells[4]) / 3;
    const drift = travel * 0.08;
    const scale = 2.6 / Math.max(across, down);
    const sunX = across * (0.5 + 0.22 * Math.sin(travel * 0.07));
    const sunY = down * (0.5 + 0.12 * Math.cos(travel * 0.05));
    const reach = Math.max(across, down) * (0.05 + 0.04 * energy + 0.1 * low);

    for (let y = 0; y < down; y += 1) {
      for (let x = 0; x < across; x += 1) {
        const bend = mist(x * scale + drift, y * scale * 1.5 - drift * 0.5, 1, 2);
        const thick = mist(x * scale - drift * 0.6 + bend * 1.4, y * scale * 2 + bend * (0.6 + middle), 9, 4);
        const wisps = clamp((thick - 0.3) / 0.45) ** 1.6;
        const distance = ((x - sunX) ** 2 + ((y - sunY) * 1.2) ** 2) / (reach * reach);
        const light = 0.5 * Math.exp(-distance) + 0.34 * Math.exp(-distance * 0.13) + 0.07;
        const grain = (scatter(x, y) - 0.5) * 0.008;
        const shade = clamp(light * (0.16 + 1.25 * wisps) * (0.35 + 0.65 * energy) + grain) * (steps.length - 1.001);
        const step = Math.floor(shade);
        const at = (y * across + x) * 4;
        for (let channel = 0; channel < 3; channel += 1) {
          picture.data[at + channel] = mix(steps[step][channel], steps[step + 1][channel], shade - step);
        }
        picture.data[at + 3] = 255;
      }
    }

    smallContext.putImageData(picture, 0, 0);
    wipe(context, moment);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(small, 0, 0, width, height);
  };
};
