// Tracks have the time they were posted, and live sets the date they were played.
const when = ({ date, postedAt }) => date ?? postedAt;
const byDate = (a, b) => (when(a) < when(b) ? -1 : 1);

// Whether an item is in what was chosen: everything, the favourites, or one label.
export const isIn = ({ label = null, favourites = false }) => (item) => (!label || item.labels.includes(label)) && (!favourites || Boolean(item.favourite));

export const arrange = (items, { order, ...chosen }) => items
  .filter(isIn(chosen))
  .sort((a, b) => (order === 'newest' ? byDate(b, a) : byDate(a, b)));

// The next (step 1) or previous (step -1) track in the list on screen. If the playing track has been
// filtered out of that list, look outwards from where it sits in the full running order.
export const neighbour = (list, slug, step, runningOrder = list) => {
  const inList = new Set(list.map((track) => track.slug));
  let index = runningOrder.findIndex((track) => track.slug === slug) + step;
  while (runningOrder[index] && !inList.has(runningOrder[index].slug)) index += step;
  return runningOrder[index] ?? null;
};

// Where an item is in the list on screen, from 1, and what comes either side of it there. It has no position if it is not
// in what was chosen.
export const findPlace = (items, slug, chosen) => {
  const list = arrange(items, chosen);
  const runningOrder = arrange(items, { order: chosen.order });
  const [previous, next] = [-1, 1].map((step) => neighbour(list, slug, step, runningOrder));
  return { previous, next, position: list.findIndex((item) => item.slug === slug) + 1 || null, count: list.length };
};

export const sharedLabels = (tracks) => {
  const counts = new Map();
  tracks.flatMap(({ labels }) => labels).forEach((label) => counts.set(label, (counts.get(label) ?? 0) + 1));
  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .filter(({ count }) => count > 1)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
};

// The label that every item has, or null if there is none.
export const labelOfAll = (items) => items[0]?.labels.find((label) => items.every(isIn({ label }))) ?? null;
