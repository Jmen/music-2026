// Each visual draws one moment of a track: (context, { width, height, song, time, week, colours }).
import { createFog } from './fog.js';
import { createPads } from './pads.js';
import { createRibbons } from './ribbons.js';
import { createSlices } from './slices.js';
import { createTunnel } from './tunnel.js';
import { createWobble } from './wobble.js';

export const VISUALS = {
  fog: createFog,
  ribbons: createRibbons,
  tunnel: createTunnel,
  wobble: createWobble,
  slices: createSlices,
  pads: createPads,
};

// The rules come from data/visuals.json. The first one that matches a label decides.
export const chooseVisual = (labels, rules) => rules.find(({ label, visual }) => (
  VISUALS[visual] && labels.includes(label)))?.visual ?? 'pads';
