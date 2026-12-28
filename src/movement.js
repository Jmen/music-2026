// Turns the saved movement of a track into something the visuals can follow.
// Everything depends only on the position in the track, so skipping and pausing always show the right picture.

export const FRAMES_PER_SECOND = 30;
export const BAND_EDGES = [20, 60, 120, 250, 500, 1000, 2500, 5000, 10500]; // Hz, from sub bass to hi-hats
export const BANDS = BAND_EDGES.length - 1;
export const DRUMS = ['kick', 'snare'];
export const FRAME_SIZE = BANDS + DRUMS.length; // each frame holds how loud every band is, then how hard each drum is hit

const RANGE = 110; // how far below its own loudest a band is still seen, about 30 decibels
const FAINTEST_TOP = 90; // stops a band that is hardly there from being blown up to full size
const FADE = { kick: 0.17, snare: 0.13 }; // seconds
const LOOK_AHEAD = 4; // seconds
const CALM_SPEED = 0.25;

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));

const percentile = (values, share) => {
  const sorted = Float32Array.from(values).sort();
  return sorted.length ? sorted[Math.floor((sorted.length - 1) * share)] : 0;
};

// Averages each value with its neighbours, looking equally far back and ahead so that nothing arrives late.
const smooth = (values, seconds) => {
  const reach = Math.max(1, Math.round((seconds * FRAMES_PER_SECOND) / 2));
  const once = (input) => {
    const sums = new Float64Array(input.length + 1);
    input.forEach((value, index) => { sums[index + 1] = sums[index] + value; });
    return Float32Array.from(input, (_, index) => {
      const from = Math.max(0, index - reach);
      const to = Math.min(input.length, index + reach + 1);
      return (sums[to] - sums[from]) / (to - from);
    });
  };
  return once(once(values));
};

const readHits = (bytes, frames, kind) => {
  const place = BANDS + DRUMS.indexOf(kind);
  const hits = [];
  for (let frame = 0; frame < frames; frame += 1) {
    const strength = (bytes[frame * FRAME_SIZE + place] ?? 0) / 255;
    if (strength) hits.push({ kind, time: frame / FRAMES_PER_SECOND, strength });
  }
  return hits;
};

// The index of the last item at or before a position, or -1.
const lastBefore = (count, valueAt, position) => {
  let low = -1;
  let high = count - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (valueAt(middle) <= position) low = middle;
    else high = middle - 1;
  }
  return low;
};

export const readMovement = (bytes) => {
  const frames = Math.max(1, Math.floor(bytes.length / FRAME_SIZE));
  const seconds = frames / FRAMES_PER_SECOND;

  const levels = Array.from({ length: BANDS }, (_, band) => {
    const heard = Float32Array.from({ length: frames }, (__, frame) => bytes[frame * FRAME_SIZE + band] ?? 0);
    const top = Math.max(FAINTEST_TOP, percentile(heard, 0.97));
    const range = Math.min(RANGE, top);
    return heard.map((value) => clamp((value - top + range) / range) ** 1.4);
  });
  const swells = levels.map((band) => smooth(band, 0.5));

  const together = smooth(Float32Array.from({ length: frames }, (_, frame) => (
    levels.reduce((sum, band) => sum + band[frame], 0) / BANDS)), 1.2);
  const fullest = percentile(together, 0.95) || 1;
  const energy = together.map((value) => clamp(value / fullest));

  const speed = (frame) => 0.35 + 0.9 * energy[frame] ** 2 + 0.5 * swells[0][frame];
  const travel = new Float64Array(frames);
  for (let frame = 1; frame < frames; frame += 1) travel[frame] = travel[frame - 1] + speed(frame) / FRAMES_PER_SECOND;

  const drums = Object.fromEntries(DRUMS.map((kind) => [kind, readHits(bytes, frames, kind)]));
  const allHits = [...drums.kick, ...drums.snare].sort((a, b) => a.time - b.time);

  const between = (values, time) => {
    const position = clamp(time * FRAMES_PER_SECOND, 0, frames - 1);
    const frame = Math.floor(position);
    const next = Math.min(frames - 1, frame + 1);
    return values[frame] + (values[next] - values[frame]) * (position - frame);
  };

  // Carries on at walking pace before the start and after the end.
  const last = (frames - 1) / FRAMES_PER_SECOND;
  const travelAt = (time) => between(travel, time) + (time - clamp(time, 0, last)) * 0.35;
  const timeAt = (distance) => {
    if (distance <= 0) return distance / 0.35;
    if (distance >= travel[frames - 1]) return last + (distance - travel[frames - 1]) / 0.35;
    const frame = lastBefore(frames, (index) => travel[index], distance);
    return (frame + (distance - travel[frame]) / (travel[frame + 1] - travel[frame])) / FRAMES_PER_SECOND;
  };

  const pulse = (kind, time) => {
    const hit = drums[kind][lastBefore(drums[kind].length, (index) => drums[kind][index].time, time)];
    return hit ? hit.strength * Math.exp((hit.time - time) / FADE[kind]) : 0;
  };

  const buildAt = (time) => {
    const now = between(energy, time);
    let most = 0;
    for (let ahead = 0.1; ahead < LOOK_AHEAD; ahead += 0.1) {
      most = Math.max(most, (between(energy, time + ahead) - now) * (1 - ahead / LOOK_AHEAD));
    }
    return most;
  };

  const at = (time) => {
    const latest = lastBefore(allHits.length, (index) => allHits[index].time, time);
    return {
      levels: levels.map((band) => between(band, time)), // each band right now, 0 to 1
      swells: swells.map((band) => between(band, time)), // the same, without the quick changes
      energy: between(energy, time), // how full this part of the track is
      build: buildAt(time), // how much fuller it is about to get
      travel: travelAt(time), // distance covered since the start
      kick: pulse('kick', time),
      snare: pulse('snare', time),
      hitCount: latest + 1,
      sinceHit: latest < 0 ? seconds : Math.max(0, time - allHits[latest].time),
    };
  };

  return { seconds, at, timeAt, hits: (from, to) => allHits.filter(({ time }) => time >= from && time < to) };
};

// For people who have asked their device for less motion: the mood of the track, drifting slowly, without the hits.
export const calm = (song) => ({
  isCalm: true,
  original: song,
  notes: song.notes,
  seconds: song.seconds,
  hits: () => [],
  timeAt: (distance) => distance / CALM_SPEED,
  at: (time) => {
    const moments = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5].map((offset) => song.at(clamp(time + offset, 0, song.seconds)));
    const average = (pick) => moments.reduce((sum, moment) => sum + pick(moment), 0) / moments.length;
    const swells = moments[0].swells.map((_, band) => average((moment) => moment.swells[band]));
    return {
      levels: swells, swells, energy: average(({ energy }) => energy), build: 0,
      travel: time * CALM_SPEED, kick: 0, snare: 0, hitCount: 0, sinceHit: song.seconds,
    };
  },
});
