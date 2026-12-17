#!/usr/bin/env node
// Turns a rea-video breakdown into the measured numbers of a style. Every number here comes from
// the file; the agent writes the rules and the ledger. With --compare it measures a render against
// a saved style.json and prints PASS or FAIL per number.
//   node scripts/style-from-rea.mjs <rea-out-dir> [--json out.json]
//   node scripts/style-from-rea.mjs <rea-out-dir> --compare styles/drafts/<slug>/style.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const quantile = (xs, q) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const r2 = (x) => Math.round(x * 100) / 100;

export function measure(b) {
  const shots = b.shots;
  const duration = shots.at(-1).end;
  const lengths = shots.map((s) => s.duration);
  const cuts = shots.slice(1).map((s) => {
    const tr = typeof s.transition_in === 'object' && s.transition_in ? s.transition_in : null;
    return { t: r2(tr ? tr.start : s.start), kind: tr ? tr.type : 'cut', ...(tr ? { dur: r2(tr.duration) } : {}) };
  });
  const kinds = {};
  for (const c of cuts) kinds[c.kind] = (kinds[c.kind] ?? 0) + 1;
  const subs = (b.packaging?.text_cues ?? []).filter((c) => c.kind === 'subtitle');
  const words = subs.map((c) => c.text.trim().split(/\s+/).length);
  const firstText = (b.packaging?.text_cues ?? []).filter((c) => c.kind !== 'title').map((c) => c.t0);
  const band = quantile(subs.map((c) => c.bbox[1] + c.bbox[3] / 2), 0.5);
  const made = {};
  for (const s of shots) {
    const v = s.verdict?.split(';')[0];
    if (v) made[v] = r2((made[v] ?? 0) + s.duration);
  }
  const a = b.audio ?? {};
  return {
    probe: { duration_s: r2(duration), width: b.source?.width ?? 0, height: b.source?.height ?? 0, fps: b.source?.fps ?? 0 },
    hook: { first_cut_s: cuts[0]?.t ?? r2(duration), text_on_screen_s: firstText.length ? r2(Math.min(...firstText)) : null },
    pacing: {
      cuts: cuts.length,
      cuts_per_min: r2((cuts.length / duration) * 60),
      asl_s: r2(duration / shots.length),
      cut_median_s: r2(quantile(lengths, 0.5)),
      cut_p90_s: r2(quantile(lengths, 0.9)),
      longest_hold_s: r2(Math.max(...lengths)),
    },
    transitions: Object.entries(kinds).map(([kind, count]) => ({ kind, count })),
    captions: subs.length
      ? {
          lines: subs.length,
          words_per_line: r2(quantile(words, 0.5)),
          line_s: r2(quantile(subs.map((c) => c.t1 - c.t0), 0.5)),
          position: band < 0.4 ? 'top' : band < 0.65 ? 'middle' : 'bottom',
        }
      : null,
    sound: {
      music: Boolean(a.music?.present),
      bpm: a.music?.tempo_bpm ?? null,
      cuts_on_beat_ratio: a.cuts_on_beat_ratio ?? null,
      sfx_hits: a.sfx?.events?.length ?? 0,
      sfx_on_cuts: b.packaging?.sfx_alignment?.sfx_on?.cut ?? 0,
    },
    made,
    edl: cuts,
  };
}

export const TOLERANCE = {
  'pacing.cuts_per_min': 0.25,
  'pacing.cut_median_s': 0.25,
  'pacing.cut_p90_s': 0.3,
  'hook.first_cut_s': 0.5,
  'captions.words_per_line': 0.35,
};

const get = (o, p) => p.split('.').reduce((x, k) => x?.[k], o);

export function compare(style, render) {
  return Object.entries(TOLERANCE).map(([key, tol]) => {
    const want = get(style, key);
    const got = get(render, key);
    if (want == null || got == null) return { key, want, got, result: 'SKIP' };
    const off = want === 0 ? Math.abs(got) : Math.abs(got - want) / Math.abs(want);
    return { key, want, got, off: r2(off), result: off <= tol ? 'PASS' : 'FAIL' };
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [dir, flag, target] = process.argv.slice(2);
  if (!dir) {
    console.error('usage: node scripts/style-from-rea.mjs <rea-out-dir> [--json out.json | --compare style.json]');
    process.exit(1);
  }
  const m = measure(JSON.parse(fs.readFileSync(path.join(dir, 'breakdown.json'), 'utf8')));
  if (flag === '--compare') {
    const rows = compare(JSON.parse(fs.readFileSync(target, 'utf8')), m);
    console.table(rows);
    process.exitCode = rows.some((r) => r.result === 'FAIL') ? 1 : 0;
  } else if (flag === '--json') {
    fs.writeFileSync(target, JSON.stringify(m, null, 2));
  } else {
    console.log(JSON.stringify(m, null, 2));
  }
}
