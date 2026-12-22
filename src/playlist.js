export const arrange = (tracks, { order, label = null }) => tracks
  .filter(({ labels }) => !label || labels.includes(label))
  .sort((a, b) => (order === 'newest' ? b.week - a.week : a.week - b.week));

// The next (step 1) or previous (step -1) track in the list on screen. If the playing track has been
// filtered out of that list, look outwards from where it sits in the full running order.
export const neighbour = (list, slug, step, runningOrder = list) => {
  const inList = new Set(list.map((track) => track.slug));
  let index = runningOrder.findIndex((track) => track.slug === slug) + step;
  while (runningOrder[index] && !inList.has(runningOrder[index].slug)) index += step;
  return runningOrder[index] ?? null;
};

export const sharedLabels = (tracks) => {
  const counts = new Map();
  tracks.flatMap(({ labels }) => labels).forEach((label) => counts.set(label, (counts.get(label) ?? 0) + 1));
  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .filter(({ count }) => count > 1)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
};
