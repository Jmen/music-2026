// Small tools shared by the visuals.

export const TURN = Math.PI * 2;
export const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const mix = (from, to, share) => from + (to - from) * share;
export const smoothstep = (share) => share * share * share * (share * (share * 6 - 15) + 10); // starts and stops gently
export const gently = (share) => smoothstep(clamp(share));
// How strongly a drum is felt, from 0 to 1. It starts just before the drum is heard, so that it can ease in and still be on time.
export const passing = (age, early, lasts) => gently((age + early) / early) * (1 - gently(age / lasts));

// Looks random, but always gives the same answer for the same numbers, so a moment is always drawn the same way.
export const scatter = (a, b = 0) => {
  let mixed = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 1274126177);
  return ((mixed ^ (mixed >>> 16)) >>> 0) / 4294967296;
};

export const channels = (hex) => [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));

export const seeThrough = (hex, opacity) => `rgba(${channels(hex).join(', ')}, ${opacity.toFixed(3)})`;

// Reads a value part-way between two items of a short list.
export const along = (values, position) => {
  const place = clamp(position, 0, values.length - 1);
  const index = Math.min(values.length - 2, Math.floor(place));
  return mix(values[index], values[index + 1], place - index);
};

export const wipe = (context, { width, height, colours }) => {
  context.globalAlpha = 1;
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = colours.page;
  context.fillRect(0, 0, width, height);
};
