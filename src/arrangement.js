// Finds the shape of a track: where the bass drops out for a breakdown, and where the drop lands once bass and drums are back.
import { gently } from './visuals/shapes.js';

const STEP = 0.1; // seconds
const PRESENT = 0.3; // how much bass counts as having it
const BREAKDOWN = 3; // seconds without bass; anything shorter is only a gap
const LASTING = 4; // seconds the bass must stay for its return to be a drop
const CLIMB = 14; // seconds before a drop that the tension starts, unless the breakdown is shorter
const RELEASE = 0.35; // seconds for a drop to let go
const EMPTIES = 1.6; // seconds for a breakdown to set in
const WAITING = 0.5; // how full it is while the bass is back but the drums are not
const BEAT = 4; // seconds of drums to listen to, long enough to tell a beat from a fill
const STEADY = 0.6; // how much of the track's usual beat counts as the drums being there

const bassAt = (song, time) => {
  const { levels, swells } = song.at(time);
  return { now: Math.max(levels[0], levels[1]), around: Math.max(swells[0], swells[1]) };
};

// The bass often comes back some bars before the drums. The drop is where the drums land, or where the bass does without them.
const findLanding = ({ hits, kicks }, from, to) => {
  const count = (start) => hits.filter((time) => time >= start && time < start + BEAT).length;
  const usual = hits.map(count).sort((a, b) => a - b)[Math.floor(hits.length * 0.9)] ?? 0;
  const isBeat = (time) => count(time) >= usual * STEADY;
  if (!usual || isBeat(from)) return from;
  const first = hits.find((time) => time > from && time < to && isBeat(time));
  if (first === undefined) return from;
  // Stray hits can lead into the beat, so take the one with the most drums after it compared with before.
  const change = (time) => count(time) - count(time - BEAT);
  const isClose = (time) => time >= first && time < Math.min(to, first + BEAT);
  // It lands on a kick, because a snare is often played as a way in.
  const landings = kicks.some(isClose) ? kicks.filter(isClose) : hits.filter(isClose);
  return landings.reduce((best, time) => (change(time) > change(best) ? time : best));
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
  const drums = song.hits(0, song.seconds);
  const timesOf = (list) => list.map(({ time }) => time);
  const beats = { hits: timesOf(drums), kicks: timesOf(drums.filter(({ kind }) => kind === 'kick')) };
  // The smoothed bass starts to rise a little early, so look for the first moment it is really there.
  return joined.map((stretch, index) => {
    if (!stretch.bass || !index || stretch.to - stretch.from < LASTING) return stretch;
    let at = stretch.from - 0.6;
    while (at < stretch.from + 1 && bassAt(song, at).now < 0.45) at += 1 / 60;
    return { ...stretch, from: at, drop: findLanding(beats, at, stretch.to), since: joined[index - 1].from };
  });
};

const known = new WeakMap();

export const readArrangement = (song) => {
  if (known.has(song)) return known.get(song);
  const parts = find(song.original ?? song).filter(({ bass }) => bass);
  const drops = parts.filter(({ drop }) => drop !== undefined);
  const letGo = (drop, time) => gently((time - drop) / RELEASE);

  const at = (time) => {
    const current = parts.findLast(({ from }) => from <= time);
    const next = drops.find(({ drop }) => drop > time);
    const last = drops.findLast(({ drop }) => drop <= time);
    const arrives = current?.drop === undefined ? 1
      : Math.max(WAITING * gently((time - current.from) / EMPTIES), letGo(current.drop, time));
    const full = current ? arrives * (1 - gently((time - current.to) / EMPTIES)) : 0;
    const start = next && Math.max(next.since, next.drop - CLIMB);
    const climb = next ? gently((time - start) / (next.drop - start)) : 0;
    const tension = Math.max(climb, last ? 1 - letGo(last.drop, time) : 0);
    return { full, tension, sinceDrop: last ? time - last.drop : Infinity };
  };

  const arrangement = { drops: drops.map(({ drop }) => drop), at };
  known.set(song, arrangement);
  return arrangement;
};
