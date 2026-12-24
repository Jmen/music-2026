// Each visual draws one moment of a track: (context, { width, height, song, time, week, colours }).
import { createFog } from './fog.js';
import { createNerves } from './nerves.js';
import { createOrbits } from './orbits.js';
import { createPads } from './pads.js';
import { createPressure } from './pressure.js';
import { createRibbons } from './ribbons.js';
import { createRidges } from './ridges.js';
import { createSlices } from './slices.js';
import { createTunnel } from './tunnel.js';
import { createWobble } from './wobble.js';

export const VISUALS = {
  fog: createFog,
  ribbons: createRibbons,
  tunnel: createTunnel,
  wobble: createWobble,
  slices: createSlices,
  pressure: createPressure,
  nerves: createNerves,
  orbits: createOrbits,
  ridges: createRidges,
  pads: createPads,
};

// Visuals that follow the tune, and so need the track's notes as well as its movement.
export const FOLLOWS_NOTES = new Set(['ridges']);

// The rules come from data/visuals.json. The first one that matches a label decides.
export const chooseVisual = (labels, rules) => rules.find(({ label, visual }) => (
  VISUALS[visual] && labels.includes(label)))?.visual ?? 'pads';
