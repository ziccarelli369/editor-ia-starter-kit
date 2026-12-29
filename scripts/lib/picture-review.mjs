import { createHash } from 'node:crypto';
import { closeSync, existsSync, openSync, readFileSync, readSync } from 'node:fs';
import { join } from 'node:path';

const FRAME_TIME = /\d+(\.\d+)?\s*s\b|\d+:\d{2}/;

/** The first 8 hex digits of the file's SHA-256: a new render gets a new id. */
export function renderId(video) {
  const hash = createHash('sha256');
  const chunk = Buffer.alloc(1 << 20);
  const fd = openSync(video, 'r');
  try {
    for (let n; (n = readSync(fd, chunk)) > 0;) hash.update(chunk.subarray(0, n));
  } finally {
    closeSync(fd);
  }
  return hash.digest('hex').slice(0, 8);
}

/** Reads the latest picture review of one render from the project's VERIFY.md. */
export function pictureReview(projectDir, video) {
  const id = renderId(video);
  const file = join(projectDir, 'VERIFY.md');
  const text = existsSync(file) ? readFileSync(file, 'utf8') : '';
  const value = label =>
    [...text.matchAll(new RegExp(`^\\W*${label} ${id}\\W*:[ \\t*]*([^\\s<].*)$`, 'gmi'))].at(-1)?.[1].trim();
  const picture = value('Picture');
  const missing = value('Missing inputs');
  const errors = [];
  if (!picture) errors.push(`VERIFY.md has no "Picture ${id}:" line with a value`);
  else if (!FRAME_TIME.test(picture)) errors.push(`"Picture ${id}:" names no frame time, such as 1.5 s or 0:07`);
  if (!missing) errors.push(`VERIFY.md has no "Missing inputs ${id}:" line with a value`);
  return { ok: !errors.length, errors, id, lines: [`Picture: ${picture}`, `Missing inputs: ${missing}`] };
}
