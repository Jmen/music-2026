// The rules for data/tracks.json, which is yours to edit.

const SAME_LABEL = { 'drum and bass': 'dnb', 'drum & bass': 'dnb', 'drum n bass': 'dnb' };

export const normaliseLabels = (labels) => [...new Set(
  labels
    .map((label) => label.trim().toLowerCase().replace(/\s+/g, ' '))
    .filter(Boolean)
    .map((label) => SAME_LABEL[label] ?? label),
)].sort();

export const applyEdit = (tracks, slug, { description, labels }) => {
  if (!tracks.some((track) => track.slug === slug)) throw new Error(`There is no track called "${slug}"`);
  if (typeof description !== 'string') throw new Error('The description must be text');
  if (!Array.isArray(labels) || labels.some((label) => typeof label !== 'string')) {
    throw new Error('The labels must be a list of text');
  }
  const paragraphs = description.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return tracks.map((track) => (track.slug === slug
    ? { ...track, labels: normaliseLabels(labels), description: paragraphs }
    : track));
};

// WeeklyBeats supplies new tracks and audio details; the words on existing tracks stay as you left them.
export const mergeSynced = (existing, synced) => {
  const bySlug = new Map(existing.map((track) => [track.slug, track]));
  for (const track of synced) {
    const { title, labels, description } = bySlug.get(track.slug) ?? track;
    bySlug.set(track.slug, { ...track, title, labels, description });
  }
  return [...bySlug.values()].sort((a, b) => a.week - b.week);
};

export const toFile = (data) => `${JSON.stringify(data, null, 2)}\n`;
