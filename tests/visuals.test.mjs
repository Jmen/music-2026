import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normaliseLabels } from '../scripts/catalogue.mjs';
import { BANDS, calm, DRUMS, FRAME_SIZE, FRAMES_PER_SECOND, readMovement } from '../src/movement.js';
import { chooseVisual, VISUALS } from '../src/visuals/index.js';

const rules = [{ label: 'liquid', visual: 'ribbons' }, { label: 'dnb', visual: 'tunnel' }];

test('the first matching rule decides the visual', () => {
  assert.equal(chooseVisual(['dnb', 'liquid'], rules), 'ribbons');
  assert.equal(chooseVisual(['dnb', 'vocal'], rules), 'tunnel');
});

test('anything without a matching rule gets the pads', () => {
  assert.equal(chooseVisual(['vocal'], rules), 'pads');
  assert.equal(chooseVisual([], rules), 'pads');
  assert.equal(chooseVisual(['dnb'], [{ label: 'dnb', visual: 'tunel' }]), 'pads');
});

test('every rule in data/visuals.json names a real visual and a label as it is saved', async () => {
  const saved = JSON.parse(await readFile(new URL('../data/visuals.json', import.meta.url), 'utf8'));
  saved.forEach(({ label, visual }) => {
    assert.ok(VISUALS[visual], `There is no visual called "${visual}"`);
    assert.deepEqual(normaliseLabels([label]), [label]);
  });
});

// Stands in for a canvas: writes down every instruction, and refuses the kind a browser would choke on.
const createSketchbook = () => {
  const instructions = [];
  const refuse = (name, values) => values.forEach((value) => {
    if (typeof value === 'number') assert.ok(Number.isFinite(value), `${name}(${values})`);
    if (typeof value === 'string') assert.doesNotMatch(value, /NaN|undefined|Infinity/, name);
  });
  const context = new Proxy({}, {
    get: (_, name) => (...values) => {
      refuse(name, values);
      if (name === 'arc') assert.ok(values[2] >= 0, `arc with a radius of ${values[2]}`);
      if (name === 'createRadialGradient') assert.ok(values[2] >= 0 && values[5] >= 0, `gradient ${values}`);
      if (name === 'createImageData') return { data: new Uint8ClampedArray(values[0] * values[1] * 4) };
      if (name === 'putImageData') instructions.push(`pixels ${values[0].data.join()}`);
      else instructions.push(`${name} ${values.map((value) => (typeof value === 'object' ? '' : value))}`);
      return name.startsWith('create') ? { addColorStop: (...stop) => refuse('addColorStop', stop) } : undefined;
    },
    set: (_, name, value) => {
      refuse(name, [value]);
      instructions.push(`${name}=${typeof value === 'object' ? '' : value}`);
      return true;
    },
  });
  return { context, instructions };
};

const colours = { page: '#131517', panel: '#1c1f23', pad: '#2c3137', ink: '#eef0f2', hot: '#f8d41e', deep: '#d4a508', bright: '#fbde46' };
const createSong = (seconds, { loudness, isHit }) => readMovement(Uint8Array.from({ length: seconds * FRAMES_PER_SECOND * FRAME_SIZE }, (_, index) => {
  const frame = Math.floor(index / FRAME_SIZE);
  const place = index % FRAME_SIZE;
  return place < BANDS ? 255 * loudness(frame, place) : 200 * isHit(frame, DRUMS[place - BANDS]);
}));
// Three seconds of silence, then every band pulsing, with kicks and snares taking turns if they are wanted.
const createBusySong = ({ drums }) => createSong(12, {
  loudness: (frame) => (frame < 90 ? 0 : Math.exp(-(frame % 10) / 6)),
  isHit: (frame, drum) => frame >= 90 && drums.includes(drum) && frame % 20 === DRUMS.indexOf(drum) * 10,
});
const busySong = createBusySong({ drums: ['kick', 'snare'] });
const silentSong = readMovement(new Uint8Array(FRAME_SIZE * FRAMES_PER_SECOND));

const sketch = (name, options) => {
  const { context, instructions } = createSketchbook();
  // Some visuals draw on a second, hidden canvas first. Its instructions count too.
  globalThis.document = { createElement: () => ({ getContext: () => context }) };
  VISUALS[name]()(context, { width: 820, height: 410, song: busySong, time: 5, week: 51, colours, ...options });
  return instructions;
};

Object.keys(VISUALS).forEach((name) => {
  test(`${name} can draw any moment at any size`, () => {
    [[320, 160], [2560, 1080], [390, 844]].forEach(([width, height]) => {
      [busySong, silentSong, calm(busySong)].forEach((song) => {
        [0, 0.01, 2.99, 3.4, 5, 11.99, 60].forEach((time) => {
          assert.ok(sketch(name, { width, height, song, time }).length > 0);
        });
      });
    });
  });

  // One bad frame shows up as a flash of the whole screen, so every frame is checked.
  test(`${name} draws every frame of a busy stretch`, () => {
    for (let frame = 0; frame < 150; frame += 1) sketch(name, { width: 160, height: 80, time: 2.5 + frame / 30 });
  });

  test(`${name} always draws a moment the same way, and moves on with the music`, () => {
    assert.deepEqual(sketch(name, { time: 5 }), sketch(name, { time: 5 }));
    assert.notDeepEqual(sketch(name, { time: 5 }), sketch(name, { time: 1 }));
  });
});

test('drums light up the tunnel without shaking its walls or the racer', () => {
  const song = createBusySong({ drums: [] });
  for (let frame = 0; frame < 40; frame += 1) {
    const time = 5 + frame / 30;
    const withDrums = new Set(sketch('tunnel', { time }));
    assert.deepEqual(sketch('tunnel', { time, song }).filter((instruction) => !withDrums.has(instruction)), []);
  }
});

const average = (values) => values.reduce((sum, value) => sum + value, 0) / (values.length || 1);

// The shapes that are only in the tunnel because of its drums, with their corners and how bright they are. The nearest is last.
const drumShapes = (drums, time, make = createBusySong) => {
  const shapes = (song) => sketch('tunnel', { time, song }).join('\n').split('beginPath').filter((shape) => /\nfill /.test(shape))
    .map((shape) => ({
      corners: [...shape.matchAll(/(?:move|line)To ([\d.-]+),([\d.-]+)/g)].map(([, x, y]) => [Number(x), Number(y)]),
      brightness: Number(shape.match(/globalAlpha=([\d.e-]+)/)?.[1] ?? 1),
    }));
  const without = new Set(shapes(make({ drums: [] })).map(({ corners }) => String(corners)));
  return shapes(make({ drums })).filter(({ corners }) => corners.length && !without.has(String(corners)));
};
const middleOf = ({ corners }) => [0, 1].map((axis) => average(corners.map((corner) => corner[axis])));
const widthOf = ({ corners }) => Math.max(...corners.map(([x]) => x)) - Math.min(...corners.map(([x]) => x));

test('kicks light the floor left of the middle, and snares right of it', () => {
  // Drums are 10 frames apart: a kick at 5.33 seconds and a snare at 5.67.
  const [kick, snare] = [middleOf(drumShapes(['kick'], 5.34).at(-1)), middleOf(drumShapes(['snare'], 5.68).at(-1))];
  assert.ok(kick[0] < 400 && kick[0] > 205 && kick[1] > 225, `${kick}`);
  assert.ok(snare[0] > 420 && snare[0] < 615 && snare[1] > 225, `${snare}`);
});

test('a drum keeps coming closer, and is brightest when it is heard', () => {
  // The kick at 5.33 is the nearest once the one before it, at 4.67, has faded.
  const [far, near, heard, passing, going] = [5.15, 5.3, 5.34, 5.42, 5.5].map((time) => drumShapes(['kick'], time).at(-1));
  [far, near, heard, passing, going].reduce((before, after) => {
    assert.ok(widthOf(after) > widthOf(before), `${[before, after].map(widthOf)}`);
    return after;
  });
  [far, near, passing, going].forEach(({ brightness }) => assert.ok(brightness < heard.brightness - 0.05, `${brightness} against ${heard.brightness}`));
  assert.ok(going.brightness < passing.brightness);
});

test('every kick is heard at the same place on the floor', () => {
  const [once, again] = [5.34, 6.0067].map((time) => widthOf(drumShapes(['kick'], time).at(-1)));
  assert.ok(Math.abs(once - again) < once * 0.03, `${[once, again]}`);
});

test('the pads of a fast roll stay apart', () => {
  const createRoll = ({ drums }) => createSong(12, { loudness: () => 0.1, isHit: (frame, drum) => drums.includes(drum) && frame % 4 === 0 });
  // Each pad's corners start with its near edge, which is lower on the screen than its far one.
  const pads = drumShapes(['kick'], 5, createRoll).map(({ corners }) => ({ near: corners[0][1], far: corners[3][1] }));
  assert.ok(pads.length > 8, `${pads.length} pads`);
  pads.sort((a, b) => a.near - b.near).slice(1).forEach((nearer, index) => assert.ok(nearer.far > pads[index].near, `pad ${index}`));
});

test('nothing marks out the lanes of the tunnel but the drums', () => {
  assert.deepEqual(sketch('tunnel', { time: 5 }).filter((instruction) => instruction.startsWith('stroke')), []);
});

// How far drums move each ribbon, from the top one down, compared with the same music without them.
const RIBBONS = 5;
const moved = (drums, time) => {
  const heights = (song) => sketch('ribbons', { time, song })
    .filter((instruction) => /^(move|line)To/.test(instruction)).map((instruction) => Number(instruction.split(',')[1]));
  const [without, withDrums] = [heights(createBusySong({ drums: [] })), heights(createBusySong({ drums }))];
  const each = without.length / RIBBONS;
  return Array.from({ length: RIBBONS }, (_, ribbon) => without.slice(ribbon * each, (ribbon + 1) * each)
    .map((height, index) => withDrums[ribbon * each + index] - height));
};
const furthest = (distances) => Math.max(...distances.map(Math.abs));

test('a kick moves the lower ribbons and a snare the upper ones', () => {
  // Drums are 10 frames apart: a kick at 5.33 seconds and a snare at 5.67.
  const kick = moved(['kick'], 5.45).map(furthest);
  assert.ok(kick[4] > 10 && kick[0] === 0 && kick[1] === 0, `${kick}`);
  const snare = moved(['snare'], 5.75).map(furthest);
  assert.ok(snare[0] > 3 && snare[3] === 0 && snare[4] === 0, `${snare}`);
});

test('drums ease the ribbons in and out without a jump', () => {
  let last = null;
  for (let frame = 0; frame < 60; frame += 1) {
    const now = moved(['kick', 'snare'], 5 + frame / 60).flat();
    if (last) assert.ok(furthest(now.map((distance, index) => distance - last[index])) < 12, `at frame ${frame}`);
    last = now;
  }
});

// Six seconds of a low hum, six with a kick and more of the sound, then six with everything going.
const buildingSong = createSong(18, {
  loudness: (frame, band) => (band < [2, 5, BANDS][Math.floor(frame / 180)] ? 1 : 0),
  isHit: (frame, drum) => (frame >= 360 ? frame % 20 === DRUMS.indexOf(drum) * 10 : frame >= 180 && drum === 'kick' && frame % 30 === 0),
});
// How far each piece of the record is from where it belongs. Each is put in its place, then the record is lined up behind it.
const strayed = (time, song = buildingSong) => {
  const steps = sketch('slices', { time, song }).filter((instruction) => instruction.startsWith('translate'))
    .map((instruction) => instruction.replace('translate ', '').split(',').map(Number));
  return Array.from({ length: Math.floor(steps.length / 2) }, (_, piece) => {
    const [[x, y], [backX, backY]] = [steps[piece * 2], steps[piece * 2 + 1]];
    return [x + backX - 410, y + backY - 205];
  });
};
const howFarApart = (time) => average(strayed(time).map(([x, y]) => Math.hypot(x, y)));

test('the record is whole when little is going on, and comes further apart as more does', () => {
  assert.equal(howFarApart(3), 0);
  assert.ok(howFarApart(9) > 5, `${howFarApart(9)}`);
  assert.ok(howFarApart(15) > howFarApart(9) * 2, `${howFarApart(15)}`);
});

test('each piece of the record always goes its own way, rather than somewhere new on every hit', () => {
  const [once, later] = [strayed(14.1), strayed(16.55)];
  once.forEach(([x, y], piece) => {
    const [laterX, laterY] = later[piece];
    const alike = (x * laterX + y * laterY) / (Math.hypot(x, y) * Math.hypot(laterX, laterY));
    assert.ok(alike > 0.9, `piece ${piece}: ${alike}`);
  });
});

test('the record opens, closes and takes a hit without a jump', () => {
  let last = null;
  for (let frame = 0; frame < 9 * 60; frame += 1) {
    const now = strayed(5 + frame / 60);
    if (last) {
      // The record is drawn in one go while it is whole, with every piece in its place.
      now.forEach(([x, y], piece) => {
        const [lastX, lastY] = last[piece] ?? [0, 0];
        const jump = Math.hypot(x - lastX, y - lastY);
        assert.ok(jump < 12, `piece ${piece} jumps ${jump.toFixed(1)} at ${(5 + frame / 60).toFixed(2)} seconds`);
      });
    }
    last = now;
  }
});

test('the ridges rise where the notes are', () => {
  // Where the highest point of a line near the front is, across the stage, when only one of 36 notes sounds.
  const peakOf = (note) => {
    const song = { ...busySong, notes: { at: () => Array.from({ length: 36 }, (_, index) => (index === note ? 1 : 0)) } };
    const lines = sketch('ridges', { time: 2.6, song }).join('\n').split('beginPath')
      .map((line) => [...line.matchAll(/(?:move|line)To ([\d.-]+),([\d.-]+)/g)].map(([, x, y]) => [Number(x), Number(y)]));
    return lines.at(-8).reduce((highest, point) => (point[1] < highest[1] ? point : highest))[0];
  };
  const [low, middle, high] = [2, 18, 34].map(peakOf);
  assert.ok(low < middle - 100 && middle < high - 100, `${[low, middle, high]}`);
});

test('the dancefloor is squeezed tight before a drop, and thrown open by it', () => {
  // Bass, eight seconds without it, then bass again.
  const song = createSong(30, { loudness: (frame, band) => (band > 1 || frame < 240 || frame >= 480 ? 1 : 0), isHit: () => false });
  const width = (time) => {
    const across = sketch('pressure', { time, song }).filter((instruction) => instruction.startsWith('arc'))
      .map((instruction) => Number(instruction.replace('arc ', '').split(',')[0]));
    return Math.max(...across) - Math.min(...across);
  };
  const [playing, squeezed, open] = [4, 15.8, 17.5].map(width);
  assert.ok(squeezed < playing * 0.75 && open > squeezed * 1.3, `${[playing, squeezed, open]}`);
});

test('a kick fires outwards through the nerves, and a snare fires inwards', () => {
  // How far from the middle the nerves that are firing are, on average. Those are drawn larger.
  const firing = (drums, time) => {
    const nerves = sketch('nerves', { time, song: createBusySong({ drums }) }).filter((instruction) => instruction.startsWith('arc'))
      .map((instruction) => instruction.replace('arc ', '').split(',').map(Number)).slice(1);
    const lit = nerves.filter(([, , size]) => size > 5);
    return average(lit.map(([x, y]) => Math.hypot((x - 410) / 2, y - 205)));
  };
  // Drums are 10 frames apart: a kick at 5.33 seconds and a snare at 5.67.
  assert.ok(firing(['kick'], 5.75) > firing(['kick'], 5.45) * 1.5, `${[5.45, 5.75].map((time) => firing(['kick'], time))}`);
  assert.ok(firing(['snare'], 6.05) < firing(['snare'], 5.75) * 0.8, `${[5.75, 6.05].map((time) => firing(['snare'], time))}`);
});
