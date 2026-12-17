import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function parseSrt(text) {
  return text.replace(/\r/g, '').trim().split(/\n\n+/).map((block) => {
    const lines = block.split('\n');
    const [a, b] = lines[1].split(' --> ').map((s) => {
      const [h, m, rest] = s.split(':');
      return +h * 3600 + +m * 60 + +rest.replace(',', '.');
    });
    return { t0: a, t1: b, text: lines.slice(2).join(' ') };
  });
}

function lev(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return d[a.length][b.length];
}

const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}$%]+/gu, '');
const plain = (s) => norm(s).normalize('NFD').replace(/\p{M}/gu, '');

export function similarity(a, b, f = norm) {
  const x = f(a);
  const y = f(b);
  return 1 - lev(x, y) / Math.max(x.length, y.length, 1);
}

export function scoreCaptions(truth, cues, window = 0.5) {
  const rows = truth.map((c) => {
    const near = cues.filter((q) => Math.abs(q.t0 - c.t0) <= window);
    const best = near.sort((p, q) => similarity(c.text, q.text) - similarity(c.text, p.text))[0];
    return best ? { err: best.t0 - c.t0, exact: similarity(c.text, best.text), noAccents: similarity(c.text, best.text, plain) } : null;
  });
  const found = rows.filter(Boolean);
  const med = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? null;
  return {
    cues: truth.length,
    found: found.length,
    onset_median_ms: Math.round(1000 * med(found.map((r) => Math.abs(r.err)))),
    onset_p90_ms: Math.round(1000 * found.map((r) => Math.abs(r.err)).sort((a, b) => a - b)[Math.floor(found.length * 0.9)]),
    text_exact: +(found.reduce((s, r) => s + r.exact, 0) / found.length).toFixed(3),
    text_no_accents: +(found.reduce((s, r) => s + r.noAccents, 0) / found.length).toFixed(3),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [srt, breakdown] = process.argv.slice(2);
  if (!srt || !breakdown) {
    console.error('usage: node captions.mjs <truth.srt> <rea breakdown.json>');
    process.exit(1);
  }
  const cues = JSON.parse(fs.readFileSync(breakdown, 'utf8')).packaging.text_cues.filter((c) => c.kind === 'subtitle');
  console.log(scoreCaptions(parseSrt(fs.readFileSync(srt, 'utf8')), cues));
}
