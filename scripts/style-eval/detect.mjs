import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { reaBin } from '../lib/rea.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REA = reaBin(path.resolve(HERE, '../..')) || 'rea-video';
const PY = process.env.REA_PYTHON || 'python';
const KIT = path.resolve(HERE, '../../.claude/skills/motion-showreel/scripts/analyze-reference.mjs');

const [detector, truthDir, outDir, ...opts] = process.argv.slice(2);
if (!detector || !truthDir || !outDir) {
  console.error('usage: node detect.mjs <kit|rea|psd> <truth-dir> <out-dir> [psd options as key=value]');
  process.exit(1);
}
fs.mkdirSync(outDir, { recursive: true });

function kit(t, work) {
  execFileSync('node', [KIT, t.video, work, '--fps', '6'], { stdio: 'ignore' });
  const line = fs.readFileSync(path.join(work, 'report.txt'), 'utf8').split('\n').find((l) => l.startsWith('hard cuts'));
  return line.split(':')[1].trim().split(/\s+/).filter(Boolean).map(Number);
}

function rea(t, work) {
  if (!fs.existsSync(path.join(work, 'breakdown.json'))) {
    execFileSync(REA, ['decompose', t.video, '-o', work, '--no-vlm', '--no-survey', '--no-ocr', '--no-packaging',
      '--no-asr', '--no-stems', '--no-moments', '--no-whole', '--lang', 'en'], { stdio: 'ignore' });
  }
  const shots = JSON.parse(fs.readFileSync(path.join(work, 'breakdown.json'), 'utf8')).shots;
  return shots.slice(1).map((s) => (typeof s.transition_in === 'object' && s.transition_in ? s.transition_in.start : s.start));
}

function psd(t) {
  const out = execFileSync(PY, ['-I', path.join(HERE, 'psd.py'), t.video, ...opts]).toString();
  return JSON.parse(out);
}

for (const f of fs.readdirSync(truthDir).filter((x) => x.endsWith('.json'))) {
  const t = JSON.parse(fs.readFileSync(path.join(truthDir, f), 'utf8'));
  const work = path.join(outDir, '_work', t.id);
  const cuts = detector === 'kit' ? kit(t, work) : detector === 'rea' ? rea(t, work) : psd(t);
  fs.writeFileSync(path.join(outDir, f), JSON.stringify({ cuts }));
  console.log(`${t.id}\t${cuts.length}`);
}
