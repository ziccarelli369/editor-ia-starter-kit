import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cueTiming } from '../scripts/lib/onsets.mjs';

const onsets = [3.28, 7.44, 7.9, 8.44];

test('a cue on its word passes even when another onset is nearer the cue', () => {
  assert.equal(cueTiming(onsets, 3.84, 3.81, 0.35).flag, null);
  assert.equal(cueTiming(onsets, 7.92, 7.88, 0.35).onset, 7.9);
});

test('a cue half a second off its heard word is flagged', () => {
  assert.equal(cueTiming(onsets, 8.4, 7.88, 0.35).flag, 'EARLY');
  assert.equal(cueTiming(onsets, 7.4, 7.88, 0.35).flag, 'LATE');
});

test('a cue with no heard word is not measured', () => {
  assert.deepEqual(cueTiming(onsets, 1, null, 0.35), { onset: null, delta: null, flag: null });
});

test('a Whisper transcript is marked, so the hearing check does not judge its timing', async () => {
  const { mkdtempSync, writeFileSync, readFileSync } = await import('node:fs');
  const { spawnSync } = await import('node:child_process');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const dir = mkdtempSync(join(tmpdir(), 'w2k-'));
  writeFileSync(join(dir, 'in.json'), JSON.stringify([{ text: 'hola', start: 0, end: 0.4 }]));
  spawnSync(process.execPath, ['scripts/whisper-to-kit.mjs', join(dir, 'in.json'), join(dir, 'out.json')]);
  assert.equal(JSON.parse(readFileSync(join(dir, 'out.json'), 'utf8')).source, 'whisper');
});
