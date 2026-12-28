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
