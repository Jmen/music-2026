// Other people's tracks to compare with. Only their names and measurements are ever kept: their average sound, and how loud
// each pitch is over time for their spectrogram. Never any audio.
import { readTags } from './audio.mjs';
import { measureFile } from './sound.mjs';

export const measureReference = async (file) => {
  const { artist, title } = await readTags(file);
  if (!artist || !title) throw new Error(`${file.pathname} has no artist and title saved in it. Add them in your music player, then try again.`);
  const { bytes, average } = await measureFile(file);
  const short = title.replace(/ \(original mix\)$/i, '');
  const slug = `${artist} ${short}`.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim().replaceAll(' ', '-');
  return { reference: { slug, artist, title: short, ...average }, bytes };
};

const nameOf = ({ artist, title }) => `${artist}: ${title}`;

// Measuring one again replaces it.
export const addReference = (references, reference) => [
  ...references.filter((other) => nameOf(other) !== nameOf(reference)), reference,
].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
