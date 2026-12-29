// Runs the site on your own machine, and saves edits made on the track pages.
import { createReadStream } from 'node:fs';
import { readFile, rename, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { applyEdit, toFile } from './catalogue.mjs';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

// Any website can point its own name at this computer. Answering only to these stops it reading or changing anything here.
const OWN_NAMES = /^(localhost|127\.0\.0\.1)(:\d+)?$/i;

const sendJson = (response, status, body) => {
  response.writeHead(status, { 'content-type': TYPES['.json'] });
  response.end(JSON.stringify(body));
};

const readBody = async (request) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
};

// Browsers need partial responses to skip through a track. GitHub Pages supports them too.
const readRange = (header, size) => {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return { start, end };
};

export const createSiteServer = (root) => {
  const dataFiles = ['data/tracks.json', 'data/live.json'].map((path) => join(root, path));
  let lastSave = Promise.resolve();

  const saveEdit = async (slug, edit) => {
    const lists = await Promise.all(dataFiles.map(async (file) => ({ file, items: JSON.parse(await readFile(file, 'utf8')) })));
    const { file, items } = lists.find((list) => list.items.some((item) => item.slug === slug)) ?? lists[0];
    const edited = applyEdit(items, slug, edit);
    await writeFile(`${file}.part`, toFile(edited));
    await rename(`${file}.part`, file);
    return edited.find((item) => item.slug === slug);
  };

  const handleEdit = async (request, response, slug) => {
    const { origin, host } = request.headers;
    if (origin && origin !== `http://${host}`) {
      return sendJson(response, 403, { error: 'Edits can only be made from this site' });
    }
    try {
      const edit = await readBody(request);
      const save = lastSave.then(() => saveEdit(slug, edit));
      lastSave = save.catch(() => {});
      return sendJson(response, 200, await save);
    } catch (error) {
      return sendJson(response, 400, { error: error.message });
    }
  };

  const handleFile = async (request, response, pathname) => {
    const file = resolve(root, `.${pathname.endsWith('/') ? `${pathname}index.html` : pathname}`);
    const info = file.startsWith(resolve(root) + sep) ? await stat(file).catch(() => null) : null;
    if (!info?.isFile()) {
      response.writeHead(404, { 'content-type': 'text/plain' });
      return response.end('Not found');
    }

    const headers = {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'accept-ranges': 'bytes',
      'cache-control': 'no-cache',
    };
    const range = readRange(request.headers.range, info.size);
    if (range && range.start > range.end) {
      response.writeHead(416, { 'content-range': `bytes */${info.size}` });
      return response.end();
    }
    const { start, end } = range ?? { start: 0, end: info.size - 1 };
    response.writeHead(range ? 206 : 200, {
      ...headers,
      'content-length': info.size ? end - start + 1 : 0,
      ...(range && { 'content-range': `bytes ${start}-${end}/${info.size}` }),
    });
    if (request.method === 'HEAD' || !info.size) return response.end();
    return createReadStream(file, { start, end }).on('error', () => response.destroy()).pipe(response);
  };

  const handle = async (request, response) => {
    if (!OWN_NAMES.test(request.headers.host)) return sendJson(response, 403, { error: 'This site only answers to localhost' });
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const slug = pathname.match(/^\/api\/tracks\/([a-z0-9-]+)$/)?.[1];
    return slug && request.method === 'PUT'
      ? handleEdit(request, response, slug)
      : handleFile(request, response, pathname);
  };

  return createServer((request, response) => {
    // Shown inside another website, the editor could be hidden under something that invites a click.
    response.setHeader('x-frame-options', 'DENY');
    handle(request, response).catch((error) => {
      console.error(error);
      response.destroy();
    });
  });
};
