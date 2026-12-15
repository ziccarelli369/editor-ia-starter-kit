#!/usr/bin/env node
// Layout check: flags where the eyes, text and images sit on a vertical frame.
// Advisory only: it never fails a video. See .claude/skills/layout-check/SKILL.md.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

export const TEMPLATE = {
  eyeBand: [0.30, 0.40],
  textBand: [0.50, 0.60],
  textFloor: 0.70,
  imageSlots: [
    { name: 'upper', x: [0.265, 0.735], y: [0.117, 0.216] },
    { name: 'lower', x: [0.265, 0.735], y: [0.602, 0.772] },
  ],
  slack: 0.02,
  margin: { top: 0.11, left: 0.14, right: 0.14 },
  descriptionTop: 0.833,
  buttons: { left: 0.86, top: 0.47 },
};

const pct = v => `${Math.round(v * 100)}%`;

export function checkLayout(spec, platformSafe = null) {
  const W = spec.width ?? 1080, H = spec.height ?? 1920, T = TEMPLATE, s = T.slack;
  const out = [];
  for (const el of spec.elements ?? []) {
    const flags = [];
    if (el.kind === 'eyes') {
      const y = el.y / H;
      if (y < T.eyeBand[0]) flags.push(['eye-line', `eyes at ${pct(y)} height: too high, aim for ${pct(T.eyeBand[0])}-${pct(T.eyeBand[1])}`]);
      else if (y > T.eyeBand[1]) flags.push(['eye-line', `eyes at ${pct(y)} height: too low, aim for ${pct(T.eyeBand[0])}-${pct(T.eyeBand[1])}`]);
    } else {
      const [x, y, w, h] = el.box;
      const l = x / W, t = y / H, r = (x + w) / W, b = (y + h) / H;
      if (el.kind === 'text') {
        const c = (t + b) / 2;
        if (b > T.textFloor) flags.push(['text-low', `text ends at ${pct(b)} height: move it up to the ${pct(T.textBand[0])}-${pct(T.textBand[1])} band`]);
        else if (c < T.textBand[0] - s || c > T.textBand[1] + s) flags.push(['text-band', `text centred at ${pct(c)} height: the template band is ${pct(T.textBand[0])}-${pct(T.textBand[1])}`]);
      }
      if (el.kind === 'image') {
        const inSlot = T.imageSlots.some(z => l >= z.x[0] - s && r <= z.x[1] + s && t >= z.y[0] - s && b <= z.y[1] + s);
        if (!inSlot) flags.push(['image-slot', 'image sits outside both image slots (above the head, or over the chest)']);
      }
      if (t < T.margin.top || l < T.margin.left || r > 1 - T.margin.right) flags.push(['edge', `inside the outer margin (top ${pct(T.margin.top)}, sides ${pct(T.margin.left)})`]);
      if (b > T.descriptionTop) flags.push(['description', `reaches ${pct(b)} height: the caption and description cover the bottom ${pct(1 - T.descriptionTop)}`]);
      if (r > T.buttons.left && b > T.buttons.top) flags.push(['buttons', 'overlaps the right-side buttons (like, comment, share)']);
      if (platformSafe) {
        const p = platformSafe;
        if (y < p.top || y + h > H - p.bottom || x < p.left || x + w > W - p.right) flags.push(['platform', `outside the platform safe area (top ${p.top}, bottom ${p.bottom}, left ${p.left}, right ${p.right} px)`]);
      }
    }
    for (const [rule, msg] of flags) out.push({ id: el.id, rule, msg, exception: el.exception ?? null });
  }
  return out;
}

function fontFile() {
  return ['C:/Windows/Fonts/arial.ttf', '/System/Library/Fonts/Supplemental/Arial.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'].find(existsSync);
}

export function overlayFilter(spec, findings) {
  const W = spec.width ?? 1080, H = spec.height ?? 1920, T = TEMPLATE;
  const box = (x, y, w, h, c, t) => `drawbox=x=${Math.round(x)}:y=${Math.round(y)}:w=${Math.round(w)}:h=${Math.round(h)}:color=${c}:t=${t}`;
  const f = [
    box(0, 0, W, T.margin.top * H, 'red@0.30', 'fill'),
    box(0, T.margin.top * H, T.margin.left * W, (T.descriptionTop - T.margin.top) * H, 'red@0.30', 'fill'),
    box((1 - T.margin.right) * W, T.margin.top * H, T.margin.right * W, (T.buttons.top - T.margin.top) * H, 'red@0.30', 'fill'),
    box((1 - T.margin.right) * W, T.buttons.top * H, T.margin.right * W, (T.descriptionTop - T.buttons.top) * H, 'red@0.55', 'fill'),
    box(0, T.descriptionTop * H, W, (1 - T.descriptionTop) * H, 'red@0.55', 'fill'),
    box(0.25 * W, T.eyeBand[0] * H, 0.5 * W, (T.eyeBand[1] - T.eyeBand[0]) * H, 'lime@0.35', 'fill'),
    box(0.1 * W, T.textBand[0] * H, 0.8 * W, (T.textBand[1] - T.textBand[0]) * H, 'yellow@0.35', 'fill'),
    ...T.imageSlots.map(z => box(z.x[0] * W, z.y[0] * H, (z.x[1] - z.x[0]) * W, (z.y[1] - z.y[0]) * H, 'lime', 6)),
  ];
  const font = fontFile();
  const label = (text, x, y, color) => font ? `drawtext=fontfile='${font.replace(':', '\\:')}':text='${text.replace(/[':\\%]/g, '')}':x=${Math.round(Math.max(0, Math.min(x, W - 18 * text.length - 12)))}:y=${Math.round(y)}:fontsize=30:fontcolor=${color}:box=1:boxcolor=black@0.6:boxborderw=6` : null;
  f.push(label('EYES', 0.25 * W + 8, T.eyeBand[0] * H + 8, 'lime'), label('TEXT', 0.1 * W + 8, T.textBand[0] * H + 8, 'yellow'),
    label('IMAGE', T.imageSlots[0].x[0] * W + 10, T.imageSlots[0].y[0] * H + 10, 'lime'), label('IMAGE', T.imageSlots[1].x[0] * W + 10, T.imageSlots[1].y[0] * H + 10, 'lime'),
    label('BUTTONS', (1 - T.margin.right) * W + 4, T.buttons.top * H + 8, 'white'), label('DESCRIPTION', 0.35 * W, H - 60, 'white'));
  for (const el of spec.elements ?? []) {
    const mine = findings.filter(x => x.id === el.id);
    const color = !mine.length ? 'lime' : mine.every(x => x.exception) ? 'orange' : 'red';
    const tag = !mine.length ? 'OK' : mine.every(x => x.exception) ? 'EXCEPTION' : 'FLAG';
    if (el.kind === 'eyes') {
      f.push(`drawbox=x=0:y=${Math.round(el.y) - 3}:w=${W}:h=6:color=${color}:t=fill`, label(`${tag} ${el.id}`, 0.02 * W, el.y - 44, color));
    } else {
      const [x, y, w, h] = el.box;
      f.push(box(x, y, w, h, color, 8), label(`${tag} ${el.id}`, x + 10, y + h + 8 > H - 40 ? y - 44 : y + h + 8, color));
    }
  }
  return f.filter(Boolean).join(',');
}

function main(argv) {
  const [file, ...rest] = argv;
  if (!file) {
    console.error('Usage: node scripts/layout-check.mjs <layout.json> [--platform <key>] [--frame <image|video>] [--at <s>] [--out <png>]');
    process.exit(2);
  }
  const opt = k => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
  const spec = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, ''));
  let safe = null;
  const platform = opt('--platform');
  if (platform) {
    const pf = resolve(import.meta.dirname, '..', 'platforms.json');
    if (!existsSync(pf)) { console.error('platforms.json not found: run without --platform'); process.exit(2); }
    safe = JSON.parse(readFileSync(pf, 'utf8'))[platform]?.safe;
    if (!safe) { console.error(`No safe zone for platform "${platform}" in platforms.json`); process.exit(2); }
  }
  const findings = checkLayout(spec, safe);
  const ids = (spec.elements ?? []).map(e => e.id);
  for (const id of ids) {
    const mine = findings.filter(x => x.id === id);
    if (!mine.length) console.log(`OK         ${id}`);
    for (const x of mine) console.log(`${x.exception ? 'EXCEPTION ' : 'FLAG      '} ${id} [${x.rule}] ${x.msg}${x.exception ? ` (reason: ${x.exception})` : ''}`);
  }
  const flags = findings.filter(x => !x.exception).length;
  console.log(`\n${flags} flag(s), ${findings.length - flags} exception(s). Advisory: nothing is blocked.`);
  const out = opt('--out');
  if (out) {
    const W = spec.width ?? 1080, H = spec.height ?? 1920, frame = opt('--frame');
    const input = frame ? [...(opt('--at') ? ['-ss', opt('--at')] : []), '-i', frame] : ['-f', 'lavfi', '-i', `color=c=0x2b2f36:s=${W}x${H}`];
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...input, '-frames:v', '1', '-vf', `scale=${W}:${H},${overlayFilter(spec, findings)}`, out], { encoding: 'utf8' });
    if (r.status !== 0) { console.error(r.stderr || 'ffmpeg failed'); process.exit(1); }
    console.log(`Overlay: ${out}`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) main(process.argv.slice(2));
