import test from 'node:test';
import assert from 'node:assert/strict';
import { boundaries, effects } from '../scripts/style-eval/truth.mjs';
import { scoreVideo } from '../scripts/style-eval/score.mjs';
import { parseSrt, scoreCaptions } from '../scripts/style-eval/captions.mjs';
import { measure, compare } from '../scripts/style-from-rea.mjs';

test('truth splits an EDL into hard, gradual and soft boundaries, and effect hits', () => {
  const crossfade = [
    { reel_in: 0, reel_out: 2.5, clip: '8', start: 4.4, src: 2.5 },
    { reel_in: 2.2, reel_out: 4.2, clip: '8', start: 44.6, src: 2, tr: 'fade' },
  ];
  assert.deepEqual(boundaries(crossfade), [{ t: 2.2, end: 2.5, kind: 'gradual', tr: 'fade' }]);

  const beatCut = {
    track: { period: 0.4 },
    edl: [
      { reel_in: 0, reel_out: 0.8, src_in: 10, f: 'a', at: 0.5 },
      { reel_in: 0.8, reel_out: 1.2, src_in: 10.8, f: 'a', at: 1, fx: ['flash'], sfx: 'hit.mp3' },
      { reel_in: 1.2, reel_out: 1.6, src_in: 50, f: 'b', at: 1 },
    ],
  };
  assert.deepEqual(boundaries(beatCut).map((c) => c.kind), ['soft', 'hard']);
  assert.deepEqual(effects(beatCut).map((e) => [e.t, e.sfx]), [[0.2, null], [1.2, 'hit.mp3'], [1.6, null]]);
});

test('scoring credits crossfades by span, forgives effect hits and counts real misses', () => {
  const truth = {
    fps: 30,
    cuts: [{ t: 1, kind: 'hard' }, { t: 2, kind: 'hard' }, { t: 3, end: 3.3, kind: 'gradual' }],
    fx: [{ t: 4 }],
  };
  const r = scoreVideo(truth, [1.02, 3.2, 4.1, 5], 2 / 30);
  assert.deepEqual([r.tp, r.fn, r.fp, r.fx], [2, 1, 1, 1]);
  assert.deepEqual(r.missed, [2]);
});

test('captions are matched by onset and scored with and without accents', () => {
  const srt = parseSrt('1\n00:00:00,200 --> 00:00:01,000\nY aún así\n\n2\n00:00:01,000 --> 00:00:02,000\nperder\n');
  const r = scoreCaptions(srt, [{ t0: 0.25, text: 'Y AUN ASI' }]);
  assert.equal(r.found, 1);
  assert.equal(r.onset_median_ms, 50);
  assert.ok(r.text_no_accents === 1 && r.text_exact < 1);
});

test('a rea breakdown becomes style numbers, and a render is compared within tolerance', () => {
  const breakdown = {
    source: { width: 1080, height: 1920, fps: 30 },
    shots: [
      { start: 0, end: 1, duration: 1, transition_in: 'start', verdict: 'live action; real material' },
      { start: 1, end: 1.5, duration: 0.5, transition_in: 'cut', verdict: 'live action' },
      { start: 1.6, end: 3, duration: 1.4, transition_in: { type: 'fade', start: 1.5, duration: 0.13 }, verdict: '3D render' },
    ],
    packaging: { text_cues: [{ kind: 'subtitle', t0: 0.2, t1: 1.2, text: 'tres palabras aquí', bbox: [0.1, 0.7, 0.8, 0.05] }] },
    audio: { music: { present: true, tempo_bpm: 120 }, sfx: { events: [{ t: 1 }] } },
  };
  const m = measure(breakdown);
  assert.deepEqual(m.edl, [{ t: 1, kind: 'cut' }, { t: 1.5, kind: 'fade', dur: 0.13 }]);
  assert.deepEqual([m.pacing.cut_median_s, m.hook.first_cut_s, m.captions.words_per_line, m.captions.position], [1, 1, 3, 'bottom']);
  assert.deepEqual(m.made, { 'live action': 1.5, '3D render': 1.4 });

  const results = Object.fromEntries(compare(m, { ...m, pacing: { ...m.pacing, cut_median_s: 2 } }).map((r) => [r.key, r.result]));
  assert.equal(results['pacing.cut_median_s'], 'FAIL');
  assert.equal(results['hook.first_cut_s'], 'PASS');
});
