import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);

// Reads an audio file as samples between -32768 and 32767. With two channels, left and right take turns.
export const decode = async (file, rate, channels = 1) => {
  const { stdout } = await run(
    'ffmpeg',
    ['-v', 'error', '-i', fileURLToPath(file), '-ac', String(channels), '-ar', String(rate), '-f', 's16le', '-'],
    { encoding: 'buffer', maxBuffer: 256 * 1024 * 1024 },
  );
  return new Int16Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + stdout.length - (stdout.length % 2)));
};

// The details saved in an audio file, such as its artist and title.
export const readTags = async (file) => {
  const { stdout } = await run('ffprobe', ['-v', 'error', '-show_entries', 'format_tags', '-of', 'json', fileURLToPath(file)]);
  const tags = Object.entries(JSON.parse(stdout).format?.tags ?? {});
  return Object.fromEntries(tags.map(([name, value]) => [name.toLowerCase(), value.trim()]));
};

// How loud a whole file is to the ear, in LUFS, as measured by the EBU R 128 standard. Silence gives null.
export const measureLoudness = async (file) => {
  const { stderr } = await run(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', fileURLToPath(file), '-map', '0:a:0', '-af', 'ebur128', '-f', 'null', '-'],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  const [, loudness] = stderr.slice(stderr.lastIndexOf('Summary:')).match(/I:\s*(-?[\d.]+) LUFS/) ?? [];
  if (loudness === undefined) throw new Error(`ffmpeg gave no loudness for ${file.pathname}`);
  return Number(loudness) <= -70 ? null : Number(loudness);
};
