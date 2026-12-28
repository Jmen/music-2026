// The colours of a spectrogram, from the page for silence, through purple, red, orange and yellow, to nearly white for the
// loudest. Each step is lighter than the one before, so louder reads as brighter even to someone who cannot tell hues apart.
const STEPS = [
  [52, 18, 88], [92, 18, 112], [140, 34, 106], [188, 54, 84], [228, 88, 50], [249, 140, 14], [248, 212, 30], [255, 250, 215],
];

export const createHeat = (page) => {
  const stops = [page, ...STEPS];
  const colours = Array.from({ length: 256 }, (_, value) => {
    const position = (value / 255) * (stops.length - 1);
    const from = Math.min(stops.length - 2, Math.floor(position));
    return stops[from].map((channel, index) => channel + (stops[from + 1][index] - channel) * (position - from));
  });
  return (level) => colours[Math.round(Math.min(1, Math.max(0, level)) * 255)];
};
