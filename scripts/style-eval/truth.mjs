import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

function probe(video) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries',
    'stream=r_frame_rate:format=duration', '-of', 'json', video]).toString();
  const j = JSON.parse(out);
  const [n, d] = j.streams[0].r_frame_rate.split('/').map(Number);
  return { fps: n / d, duration: Number(j.format.duration) };
}

function segments(edl) {
  const list = Array.isArray(edl) ? edl : edl.edl;
  return list.filter((s) => s.reel_in !== undefined);
}

function srcIn(s) {
  return s.src_in ?? s.start ?? s.at ?? s.b;
}

function srcOut(s) {
  if (s.src_out !== undefined) return s.src_out;
  const dur = s.reel_out - s.reel_in;
  const speed = typeof s.speed === 'number' ? s.speed : 1;
  return srcIn(s) + (s.src ?? dur * speed);
}

export function boundaries(edl) {
  const segs = segments(edl);
  const cuts = [];
  for (let i = 1; i < segs.length; i++) {
    const a = segs[i - 1];
    const b = segs[i];
    const sameFile = (a.f ?? a.m ?? null) === (b.f ?? b.m ?? null) && (a.f ?? a.m) !== undefined;
    const special = [a.kind, b.kind].some((k) => k === 'freeze' || k === 'rewind');
    const contiguous = sameFile && Math.abs(srcOut(a) - srcIn(b)) < 0.05;
    if (b.tr && a.reel_out > b.reel_in) {
      cuts.push({ t: b.reel_in, end: a.reel_out, kind: 'gradual', tr: b.tr });
      continue;
    }
    const kind = special || contiguous ? 'soft' : 'hard';
    cuts.push({ t: b.reel_in, kind });
  }
  return cuts;
}

export function effects(edl) {
  const period = edl.track?.period;
  if (!period) return [];
  return segments(edl)
    .filter((s) => s.at !== undefined)
    .map((s) => ({ t: +(s.reel_in + s.at * period).toFixed(3), fx: ['punch', ...(s.fx ?? [])], sfx: s.sfx ?? null }));
}

function main() {
  const [manifestPath, outDir] = process.argv.slice(2);
  if (!manifestPath || !outDir) {
    console.error('usage (from the repo root): node truth.mjs <manifest.json> <out-dir>');
    process.exit(1);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const root = process.cwd();
  fs.mkdirSync(outDir, { recursive: true });
  for (const item of manifest.videos) {
    const video = path.resolve(root, item.video);
    const edl = JSON.parse(fs.readFileSync(path.resolve(root, item.edl), 'utf8'));
    const { fps, duration } = probe(video);
    const truth = { id: item.id, project: item.project, video, method: item.method, fps, duration, cuts: boundaries(edl), fx: effects(edl) };
    fs.writeFileSync(path.join(outDir, `${item.id}.json`), JSON.stringify(truth, null, 1));
    const hard = truth.cuts.filter((c) => c.kind === 'hard').length;
    console.log(`${item.id}\t${duration.toFixed(2)}s\t${truth.cuts.length} cuts (${hard} hard)`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
