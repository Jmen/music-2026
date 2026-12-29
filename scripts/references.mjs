// Other people's tracks to compare with. Only their names and measurements are ever kept: their average sound, and how loud
// each pitch is over time for their spectrogram. Never any audio.
import { readTags } from './audio.mjs';
import { measureFile } from './sound.mjs';

export const measureReference = async (file) => {
  const { artist, title } = await readTags(file);
  if (!artist || !title) throw new Error(`${file.pathname} has no artist and title saved in it. Add them in your music player, then try again.`);
  const { bytes, average } = await measureFile(file);
  const short = title.replace(/ \(original mix\)$/i, '');
  return { reference: { artist, title: short, ...average }, bytes };
};

const isSame = (a) => (b) => a.artist === b.artist && a.title === b.title;

// The name of a reference's file. One that was measured before keeps its own, and no two share one, even if their names are
// nearly the same or have no letters from A to Z.
export const chooseSlug = (references, reference) => {
  const before = references.find(isSame(reference));
  if (before) return before.slug;
  const plain = `${reference.artist} ${reference.title}`.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim().replaceAll(' ', '-') || 'reference';
  const isTaken = (slug) => references.some((other) => other.slug === slug);
  let slug = plain;
  for (let number = 2; isTaken(slug); number += 1) slug = `${plain}-${number}`;
  return slug;
};

const nameOf = ({ artist, title }) => `${artist}: ${title}`;

// Measuring one again replaces it.
export const addReference = (references, reference) => [
  ...references.filter((other) => !isSame(reference)(other)), reference,
].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
