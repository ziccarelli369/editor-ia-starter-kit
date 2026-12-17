import fs from 'node:fs';
import path from 'node:path';
import { matchCuts, f1 } from './score.mjs';

const [truthDir, reaDir] = process.argv.slice(2);
if (!truthDir || !reaDir) {
  console.error('usage: node sfx.mjs <truth-dir> <dir of rea outputs, one folder per video id>');
  process.exit(1);
}
const total = { tp: 0, fp: 0, fn: 0 };
for (const f of fs.readdirSync(truthDir).filter((x) => x.endsWith('.json'))) {
  const t = JSON.parse(fs.readFileSync(path.join(truthDir, f), 'utf8'));
  const hits = (t.fx ?? []).filter((e) => e.sfx).map((e) => e.t);
  const b = path.join(reaDir, t.id, 'breakdown.json');
  if (!hits.length || !fs.existsSync(b)) continue;
  const pred = (JSON.parse(fs.readFileSync(b, 'utf8')).audio?.sfx?.events ?? []).map((e) => e.t);
  const m = matchCuts(hits, pred, 0.1);
  for (const k of ['tp', 'fp', 'fn']) total[k] += m[k];
  console.log(t.id, `${m.tp}/${hits.length} found, ${m.fp} extra`);
}
console.log('total', total, f1(total));
