import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function matchCuts(truth, pred, tol) {
  const used = new Set();
  let tp = 0;
  const missed = [];
  for (const t of truth) {
    let best = -1;
    let bestD = Infinity;
    pred.forEach((p, i) => {
      const d = Math.abs(p - t);
      if (!used.has(i) && d <= tol && d < bestD) { best = i; bestD = d; }
    });
    if (best >= 0) { used.add(best); tp++; } else missed.push(t);
  }
  const extra = pred.filter((_, i) => !used.has(i));
  return { tp, fn: truth.length - tp, fp: extra.length, missed, extra };
}

export function f1({ tp, fp, fn }) {
  const p = tp + fp ? tp / (tp + fp) : 1;
  const r = tp + fn ? tp / (tp + fn) : 1;
  return { precision: p, recall: r, f1: p + r ? (2 * p * r) / (p + r) : 0 };
}

export function scoreVideo(truth, pred, tol) {
  const hard = truth.cuts.filter((c) => c.kind === 'hard').map((c) => c.t);
  const soft = truth.cuts.filter((c) => c.kind === 'soft').map((c) => c.t);
  const gradual = truth.cuts.filter((c) => c.kind === 'gradual');
  const fxT = (truth.fx ?? []).map((e) => e.t);
  const inGrad = (x) => gradual.some((g) => x >= g.t - tol && x <= g.end + tol);
  const m = matchCuts(hard, pred, tol);
  const left = m.extra.filter((x) => !soft.some((t) => Math.abs(t - x) <= tol));
  const gradHit = gradual.filter((g) => left.some((x) => x >= g.t - tol && x <= g.end + tol));
  const rest = left.filter((x) => !inGrad(x));
  const extra = rest.filter((x) => !fxT.some((e) => x >= e - tol && x <= e + 0.2));
  const missed = [...m.missed, ...gradual.filter((g) => !gradHit.includes(g)).map((g) => `${g.t}~${g.end}`)];
  return { tp: m.tp + gradHit.length, fn: missed.length, fp: extra.length, fx: rest.length - extra.length, missed, extra };
}

function add(a, b) {
  for (const k of ['tp', 'fp', 'fn', 'fx']) a[k] = (a[k] ?? 0) + b[k];
  return a;
}

function main() {
  const [truthDir, ...predDirs] = process.argv.slice(2);
  if (!truthDir || !predDirs.length) {
    console.error('usage: node score.mjs <truth-dir> <pred-dir>...');
    process.exit(1);
  }
  const frames = [1, 2, 5];
  const truths = fs.readdirSync(truthDir).filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(fs.readFileSync(path.join(truthDir, f), 'utf8')));
  const rows = [];
  const byProject = [];
  for (const predDir of predDirs) {
    const name = path.basename(predDir);
    const totals = Object.fromEntries(frames.map((k) => [k, {}]));
    const projects = {};
    const detail = [];
    for (const truth of truths) {
      const predFile = path.join(predDir, `${truth.id}.json`);
      if (!fs.existsSync(predFile)) continue;
      const pred = JSON.parse(fs.readFileSync(predFile, 'utf8')).cuts;
      for (const k of frames) {
        const r = scoreVideo(truth, pred, k / truth.fps);
        add(totals[k], r);
        if (k === 2) {
          add((projects[truth.project ?? truth.id] ??= {}), r);
          detail.push({ id: truth.id, missed: r.missed, extra: r.extra });
        }
      }
    }
    const row = { detector: name };
    for (const k of frames) {
      const s = f1(totals[k]);
      row[`F1@${k}f`] = s.f1.toFixed(3);
      if (k === 2) Object.assign(row, { P: s.precision.toFixed(3), R: s.recall.toFixed(3), ...totals[k] });
    }
    rows.push(row);
    byProject.push({ detector: name, ...Object.fromEntries(Object.entries(projects).map(([p, t]) => [p, f1(t).f1.toFixed(3)])) });
    fs.writeFileSync(path.join(predDir, '_errors.json'), JSON.stringify(detail, null, 1));
  }
  console.table(rows);
  console.log('F1@2f by project');
  console.table(byProject);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
