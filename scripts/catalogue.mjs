// The rules for data/tracks.json, which is yours to edit.

const SAME_LABEL = { 'drum and bass': 'dnb', 'drum & bass': 'dnb', 'drum n bass': 'dnb' };

export const normaliseLabels = (labels) => [...new Set(
  labels
    .map((label) => label.trim().toLowerCase().replace(/\s+/g, ' '))
    .filter(Boolean)
    .map((label) => SAME_LABEL[label] ?? label),
)].sort();

export const applyEdit = (tracks, slug, { description, labels, favourite }) => {
  if (!tracks.some((track) => track.slug === slug)) throw new Error(`There is no track called "${slug}"`);
  if (typeof description !== 'string') throw new Error('The description must be text');
  if (!Array.isArray(labels) || labels.some((label) => typeof label !== 'string')) {
    throw new Error('The labels must be a list of text');
  }
  if (!['undefined', 'boolean'].includes(typeof favourite)) throw new Error('Whether it is a favourite must be true or false');
  const paragraphs = description.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return tracks.map((track) => {
    if (track.slug !== slug) return track;
    const { favourite: was, ...rest } = track;
    // Only favourites are marked, so that the file stays short.
    return { ...rest, labels: normaliseLabels(labels), description: paragraphs, ...((favourite ?? was) && { favourite: true }) };
  });
};

// Where a track from WeeklyBeats lives here. One you have renamed has its name there saved as `weeklybeats`.
export const homeOf = (existing, { slug, week }) => {
  const saved = existing.find((track) => [track.slug, track.weeklybeats].includes(slug));
  return { slug: saved?.slug ?? slug, audio: saved?.audio ?? `audio/${String(week).padStart(2, '0')}-${slug}.mp3` };
};

// Going by what was last seen on WeeklyBeats, and not by the file here, leaves your own export alone if you swap it in.
export const needsDownload = ({ hasFile, seen, there }) => !hasFile || seen !== there;

// WeeklyBeats supplies new tracks and audio details; the words on existing tracks stay as you left them.
export const mergeSynced = (existing, synced) => {
  const bySlug = new Map(existing.map((track) => [track.slug, track]));
  for (const track of synced) {
    const saved = bySlug.get(track.slug) ?? track;
    const { title, labels, description } = saved;
    bySlug.set(track.slug, { ...saved, ...track, title, labels, description });
  }
  return [...bySlug.values()].sort((a, b) => a.week - b.week);
};

export const toFile = (data) => `${JSON.stringify(data, null, 2)}\n`;
