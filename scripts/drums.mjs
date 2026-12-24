// Finds the kicks and snares in a track, so that the visuals can show each one as it is heard.

const BLOCK = 0.005; // seconds; drums are too quick to be told apart in anything much longer
const PITCHES = { low: [40, 110], box: [300, 900], crack: [2000, 6000] }; // Hz
const APART = 0.075; // seconds: just under a sixteenth note in drum and bass
const NEEDED = 0.35; // how strong a hit must be, next to a typical one

const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));

// Keeps only what is above or below a pitch.
const filter = (samples, rate, pitch, keep) => {
  const turn = (2 * Math.PI * pitch) / rate;
  const alpha = Math.sin(turn) / Math.SQRT2;
  const cosine = Math.cos(turn);
  const scale = 1 + alpha;
  const outer = (keep === 'above' ? (1 + cosine) / 2 : (1 - cosine) / 2) / scale;
  const middle = (keep === 'above' ? -(1 + cosine) : 1 - cosine) / scale;
  const [back1, back2] = [(-2 * cosine) / scale, (1 - alpha) / scale];
  const filtered = new Float32Array(samples.length);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let index = 0; index < samples.length; index += 1) {
    const x = samples[index];
    const y = outer * x + middle * x1 + outer * x2 - back1 * y1 - back2 * y2;
    [x2, x1, y2, y1] = [x1, x, y1, y];
    filtered[index] = y;
  }
  return filtered;
};

const loudness = (samples, rate, [low, high]) => {
  const band = filter(filter(samples, rate, low, 'above'), rate, high, 'below');
  const size = rate * BLOCK;
  return Float32Array.from({ length: Math.floor(samples.length / size) }, (_, block) => {
    let sum = 0;
    const end = Math.floor((block + 1) * size);
    for (let index = Math.floor(block * size); index < end; index += 1) sum += band[index] ** 2;
    return Math.sqrt(sum / size);
  });
};

// How much louder it gets around each block, comparing a stretch after it with the moment before, in blocks.
const rise = (loud, from, to) => {
  const sums = new Float64Array(loud.length + 1);
  loud.forEach((value, block) => { sums[block + 1] = sums[block] + value; });
  const mean = (start, end) => {
    const [first, last] = [clamp(start, 0, loud.length), clamp(end, 0, loud.length)];
    return last > first ? (sums[last] - sums[first]) / (last - first) : 0;
  };
  return Float32Array.from(loud, (_, block) => Math.max(0, mean(block + from, block + to) - mean(block - 7, block - 1)));
};

// The blocks that are the highest for a drum's length on either side.
const summits = (values) => {
  const reach = Math.round(APART / BLOCK);
  const found = [];
  values.forEach((value, block) => {
    if (value <= 0) return;
    for (let near = Math.max(0, block - reach); near <= Math.min(values.length - 1, block + reach); near += 1) {
      if (values[near] > value || (values[near] === value && near < block)) return;
    }
    found.push(block);
  });
  return found;
};

// The size of a typical strong one, so that quiet and loud tracks can be treated alike.
const typicalOf = (values) => {
  const heights = Float32Array.from(summits(values), (block) => values[block]).sort();
  return heights.length ? Math.max(heights[Math.floor((heights.length - 1) * 0.85)], heights.at(-1) * 0.4) : 0;
};
const compare = (values, typical) => (typical > 1 ? values.map((value) => value / typical) : new Float32Array(values.length));

// The length of a sixteenth note, and where the first one falls, if the track keeps a steady tempo.
const findSteps = (hits) => {
  let best = { together: 0 };
  for (let tempo = 120; tempo <= 180; tempo += 0.25) {
    const step = 60 / tempo / 4;
    let [x, y, all] = [0, 0, 0];
    hits.forEach(({ time, snare, kick }) => {
      const weight = Math.min(1, Math.max(snare, kick));
      x += weight * Math.cos((2 * Math.PI * time) / step);
      y += weight * Math.sin((2 * Math.PI * time) / step);
      all += weight;
    });
    const together = Math.hypot(x, y) / all;
    if (together > best.together) best = { together, step, start: (Math.atan2(y, x) / (2 * Math.PI)) * step };
  }
  return best.together > 0.6 ? best : null;
};

// Drum patterns repeat, so a drum that keeps coming back at the same place in the bar is believed over a one-off.
const believeRepeats = (hits) => {
  const steps = hits.length > 40 ? findSteps(hits) : null;
  if (!steps) return hits;
  const place = ({ time }) => (((Math.round((time - steps.start) / steps.step)) % 16) + 16) % 16;
  const usual = Object.fromEntries(['kick', 'snare'].map((kind) => {
    const sums = new Array(16).fill(0);
    hits.forEach((hit) => { sums[place(hit)] += Math.min(1, hit[kind]) ** 2; });
    const most = Math.max(...sums) || 1;
    return [kind, sums.map((sum) => sum / most)];
  }));
  const believe = (hit, kind) => hit[kind] * (0.3 + 0.7 * usual[kind][place(hit)]);
  return hits.map((hit) => ({ time: hit.time, kick: believe(hit, 'kick'), snare: believe(hit, 'snare') }));
};

export const findDrums = (samples, rate) => {
  const { low, box, crack } = Object.fromEntries(
    Object.entries(PITCHES).map(([name, pitches]) => [name, loudness(samples, rate, pitches)]),
  );
  // Every drum starts with a snap across the higher pitches. What rings on afterwards says which drum it was:
  // a snare hisses and a kick booms. A hi-hat has no box to it, and a bass note has no snap.
  const rises = { snap: rise(crack, 0, 3), knock: rise(box, 0, 4), hiss: rise(crack, 5, 17), boom: rise(low, 2, 14) };
  const typical = Object.fromEntries(Object.entries(rises).map(([name, values]) => [name, typicalOf(values)]));
  // Without this, a track that has no kick at all would have the faintest rumble counted as one.
  typical.boom = Math.max(typical.boom, typical.knock);
  const { snap, knock, hiss, boom } = Object.fromEntries(
    Object.entries(rises).map(([name, values]) => [name, compare(values, typical[name])]),
  );
  const attack = snap.map((value, block) => Math.min(1, value) + Math.min(1, knock[block]) + 0.5 * Math.min(1, boom[block]));

  const near = (values, block) => Math.max(values[block - 1] ?? 0, values[block], values[block + 1] ?? 0);
  const hits = summits(attack).map((block) => ({
    time: block * BLOCK,
    snare: Math.sqrt(near(hiss, block) * Math.min(1.2, near(knock, block))),
    // Under a loud bass a kick hardly booms, but it still knocks, and nothing hisses after it.
    kick: clamp(near(snap, block) * 3) * Math.max(
      near(boom, block) * clamp(0.4 + near(knock, block)),
      Math.min(1, near(knock, block)) * clamp(1.1 - 1.6 * near(hiss, block)),
    ),
  })).filter(({ snare, kick }) => Math.max(snare, kick) >= NEEDED);

  const likely = believeRepeats(hits);
  return Object.fromEntries(['kick', 'snare'].map((kind) => {
    const other = kind === 'kick' ? 'snare' : 'kick';
    const chosen = likely.filter((hit) => hit[kind] >= NEEDED && hit[kind] > hit[other]);
    const strongest = Math.max(...chosen.map((hit) => hit[kind]));
    return [kind, chosen.map((hit) => ({ time: hit.time, strength: hit[kind] / strongest }))];
  }));
};
