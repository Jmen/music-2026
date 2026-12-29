import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSiteServer } from '../scripts/server.mjs';

let folder; let server; let site;
const saved = async () => JSON.parse(await readFile(join(folder, 'site/data/tracks.json'), 'utf8'));
const save = (slug, body, headers = {}) => fetch(`${site}/api/tracks/${slug}`, {
  method: 'PUT', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
});

before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'weeklybeats-'));
  await mkdir(join(folder, 'site/data'), { recursive: true });
  await writeFile(join(folder, 'secret.txt'), 'secret');
  await writeFile(join(folder, 'site/index.html'), '<h1>Home</h1>');
  await writeFile(join(folder, 'site/song.mp3'), '0123456789');
  await writeFile(join(folder, 'site/data/tracks.json'), JSON.stringify(
    ['go-fast', 'jump'].map((slug) => ({ slug, labels: [], description: [] })),
  ));
  await writeFile(join(folder, 'site/data/live.json'), JSON.stringify([{ slug: 'gig', labels: [], description: [] }]));
  server = createSiteServer(join(folder, 'site'));
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  site = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
  await rm(folder, { recursive: true });
});

test('serves the home page', async () => {
  const response = await fetch(site);
  assert.match(response.headers.get('content-type'), /text\/html/);
  assert.equal(await response.text(), '<h1>Home</h1>');
});

test('serves part of a track so you can skip through it', async () => {
  const response = await fetch(`${site}/song.mp3`, { headers: { range: 'bytes=2-4' } });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-range'), 'bytes 2-4/10');
  assert.equal(await response.text(), '234');
});

test('does not serve files outside the site', async () => {
  assert.equal((await fetch(`${site}/..%2fsecret.txt`)).status, 404);
});

test('saves an edit to the data file', async () => {
  const response = await save('go-fast', { description: 'New words', labels: ['vocal'] });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { slug: 'go-fast', labels: ['vocal'], description: ['New words'] });
  assert.deepEqual((await saved())[0].description, ['New words']);
});

test('saves an edit to a live set in its own file', async () => {
  const tracks = await saved();
  assert.equal((await save('gig', { description: 'Great night', labels: ['live'] })).status, 200);
  const live = JSON.parse(await readFile(join(folder, 'site/data/live.json'), 'utf8'));
  assert.deepEqual(live, [{ slug: 'gig', labels: ['live'], description: ['Great night'] }]);
  assert.deepEqual(await saved(), tracks);
});

test('keeps both edits when two are saved at once', async () => {
  await Promise.all(['go-fast', 'jump'].map((slug) => save(slug, { description: slug, labels: [] })));
  assert.deepEqual((await saved()).map(({ description }) => description), [['go-fast'], ['jump']]);
});

test('explains why a bad edit was refused, and leaves the data alone', async () => {
  const original = await saved();
  const response = await save('nope', { description: '', labels: [] });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /nope/);
  assert.deepEqual(await saved(), original);
});

test('refuses edits sent by another website', async () => {
  const response = await save('go-fast', { description: 'x', labels: [] }, { origin: 'https://example.com' });
  assert.equal(response.status, 403);
});

// A website can give its own name this computer's address, and its pages then count as coming from this site.
const askAs = (host, { path = '/', method = 'GET', body } = {}) => new Promise((done, fail) => {
  const { port } = server.address();
  const headers = { host: `${host}:${port}`, ...(body && { origin: `http://${host}:${port}` }) };
  request({ host: '127.0.0.1', port, path, method, headers }, (response) => {
    response.resume();
    done(response.statusCode);
  }).on('error', fail).end(body);
});

test('answers only to its own name, so that another website cannot pose as this one', async () => {
  const original = await saved();
  const edit = { path: '/api/tracks/go-fast', method: 'PUT', body: JSON.stringify({ description: 'x', labels: [] }) };
  assert.equal(await askAs('evil.example'), 403);
  assert.equal(await askAs('localhost.evil.example'), 403);
  assert.equal(await askAs('evil.example', edit), 403);
  assert.deepEqual(await saved(), original);

  assert.equal(await askAs('localhost'), 200);
  assert.equal(await askAs('127.0.0.1'), 200);
  assert.equal(await askAs('localhost', edit), 200);
});

test('no other website can show this one inside its own page', async () => {
  const answers = await Promise.all([fetch(site), fetch(`${site}/song.mp3`), fetch(`${site}/nope`), save('nope', { description: '', labels: [] })]);
  assert.deepEqual(answers.map(({ headers }) => headers.get('x-frame-options')), answers.map(() => 'DENY'));
});
