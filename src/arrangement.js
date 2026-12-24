// Finds the shape of a track: where the bass drops out for a breakdown, and where it comes back for the drop.
import { gently } from './visuals/shapes.js';

const STEP = 0.1; // seconds
const PRESENT = 0.3; // how much bass counts as having it
const BREAKDOWN = 3; // seconds without bass; anything shorter is only a gap
const LASTING = 4; // seconds the bass must stay for its return to be a drop
const CLIMB = 14; // seconds before a drop that the tension starts, unless the breakdown is shorter
const RELEASE = 0.35; // seconds for a drop to let go
const EMPTIES = 1.6; // seconds for a breakdown to set in

const bassAt = (song, time) => {
  const { levels, swells } = song.at(time);
  return { now: Math.max(levels[0], levels[1]), around: Math.max(swells[0], swells[1]) };
};

const find = (song) => {
  // Stretches with and without bass, ignoring gaps too short to be a breakdown.
  const stretches = [];
  for (let time = 0; time < song.seconds; time += STEP) {
    const bass = bassAt(song, time).around > PRESENT;
    if (stretches.at(-1)?.bass === bass) stretches.at(-1).to = time + STEP;
    else stretches.push({ bass, from: time, to: time + STEP });
  }
  const joined = [];
  stretches.forEach((stretch) => {
    const isGap = !stretch.bass && joined.length && stretch.to < song.seconds - STEP && stretch.to - stretch.from < BREAKDOWN;
    if (joined.at(-1) && (isGap || joined.at(-1).bass === stretch.bass)) joined.at(-1).to = stretch.to;
    else joined.push({ ...stretch });
  });
  // The smoothed bass starts to rise a little early, so look for the first moment it is really there.
  return joined.map((stretch, index) => {
    if (!stretch.bass || !index || stretch.to - stretch.from < LASTING) return stretch;
    let at = stretch.from - 0.6;
    while (at < stretch.from + 1 && bassAt(song, at).now < 0.45) at += 1 / 60;
    return { ...stretch, from: at, drop: at, since: joined[index - 1].from };
  });
};

const known = new WeakMap();

export const readArrangement = (song) => {
  if (known.has(song)) return known.get(song);
  const parts = find(song).filter(({ bass }) => bass);
  const drops = parts.filter(({ drop }) => drop !== undefined);

  const at = (time) => {
    const current = parts.findLast(({ from }) => from <= time);
    const next = drops.find(({ drop }) => drop > time);
    const last = drops.findLast(({ drop }) => drop <= time);
    const letGo = last ? gently((time - last.drop) / RELEASE) : 1;
    const arrives = current?.drop === undefined ? 1 : letGo;
    const full = current ? arrives * (1 - gently((time - current.to) / EMPTIES)) : 0;
    const climbs = next && (!current || time > current.to);
    const start = next && Math.max(next.since, next.drop - CLIMB);
    const tension = climbs ? gently((time - start) / (next.drop - start)) : (last && 1 - letGo) || 0;
    return { full, tension, sinceDrop: last ? time - last.drop : Infinity };
  };

  const arrangement = { drops: drops.map(({ drop }) => drop), at };
  known.set(song, arrangement);
  return arrangement;
};
