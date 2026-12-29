import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { renderId } from '../scripts/lib/picture-review.mjs';
const root = resolve(import.meta.dirname, '..');

test('stage keeps every round; promote leaves one unversioned final per deliverable; clean empties staging only', () => {
  const kit = mkdtempSync(join(tmpdir(), 'kit-deliver-'));
  try {
    for (const f of ['deliver.mjs', 'clean-staging.mjs', 'lib']) cpSync(join(root, 'scripts', f), join(kit, 'scripts', f), { recursive: true });
    cpSync(join(root, 'kit.config.json'), join(kit, 'kit.config.json'));
    const id = '2026-01-01-demo';
    const project = join(kit, 'video-projects', id);
    mkdirSync(join(project, 'renders'), { recursive: true });
    writeFileSync(join(project, 'project.json'), JSON.stringify({ id, slug: 'demo', status: 'editing', deliverables: [] }));
    const render = (f, text) => {
      writeFileSync(join(project, 'renders', f), text);
      const id = renderId(join(project, 'renders', f));
      writeFileSync(join(project, 'VERIFY.md'), `Picture ${id}: 0.5 s and 3 s, clean\nMissing inputs ${id}: none\n`, { flag: 'a' });
      return join(project, 'renders', f);
    };
    const run = (script, ...args) => spawnSync(process.execPath, [join(kit, 'scripts', script), ...args], { encoding: 'utf8' });
    const ok = r => { assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout; };
    const outbox = () => readdirSync(join(kit, 'outbox', id)).sort();
    const read = f => readFileSync(join(kit, 'outbox', id, f), 'utf8');

    ok(run('deliver.mjs', id, '--stage', '--video', render('a.mp4', 'v1'), '--cover', render('a.png', 'c1'), '--srt', render('a.srt', 's1')));
    assert.match(ok(run('deliver.mjs', id, '--stage', '--video', render('b.mp4', 'v2'), '--cover', render('b.png', 'c2'))), /demo v2/);
    assert.deepEqual(readdirSync(join(kit, 'staging', id)).sort(), ['demo-v1-cover.png', 'demo-v1-srt.srt', 'demo-v1-video.mp4', 'demo-v2-cover.png', 'demo-v2-video.mp4']);
    assert.ok(!existsSync(join(kit, 'outbox')), 'stage writes nothing to outbox');

    ok(run('deliver.mjs', id, '--stage', '--video', render('c.mp4', 'v3')));
    assert.match(run('deliver.mjs', id, '--promote', '3').stderr, /Promote blocked.*Missing.*cover/);

    ok(run('deliver.mjs', id, '--promote', '1'));
    assert.deepEqual(outbox(), ['demo-cover.png', 'demo-srt.srt', 'demo-video.mp4']);
    assert.equal(read('demo-video.mp4'), 'v1');
    ok(run('deliver.mjs', id, '--promote', '2'));
    assert.deepEqual(outbox(), ['demo-cover.png', 'demo-video.mp4']);
    assert.equal(read('demo-video.mp4'), 'v2');
    const doc = JSON.parse(readFileSync(join(project, 'project.json'), 'utf8'));
    assert.deepEqual(doc.deliverables.map(d => [d.name, d.version, d.files]), [['demo', 2, { video: 'demo-video.mp4', cover: 'demo-cover.png' }]]);
    assert.equal(doc.status, 'delivered');

    assert.match(ok(run('clean-staging.mjs', id, '--older-than', '1')), /Nothing to clean/);
    assert.match(ok(run('clean-staging.mjs')), /Removed 6 staged file/);
    assert.deepEqual(readdirSync(join(kit, 'staging')), []);
    assert.deepEqual(outbox(), ['demo-cover.png', 'demo-video.mp4']);
    assert.equal(readdirSync(join(project, 'renders')).length, 6);
  } finally {
    rmSync(kit, { recursive: true, force: true });
  }
});

test('stage refuses a video with no picture review of that render, and prints the review when it passes', () => {
  const kit = mkdtempSync(join(tmpdir(), 'kit-review-'));
  try {
    for (const f of ['deliver.mjs', 'lib']) cpSync(join(root, 'scripts', f), join(kit, 'scripts', f), { recursive: true });
    cpSync(join(root, 'kit.config.json'), join(kit, 'kit.config.json'));
    const project = join(kit, 'video-projects', 'demo');
    mkdirSync(project, { recursive: true });
    writeFileSync(join(project, 'project.json'), JSON.stringify({ id: 'demo', slug: 'demo', deliverables: [] }));
    const video = join(project, 'a.mp4');
    const cover = join(project, 'a.png');
    writeFileSync(video, 'v');
    writeFileSync(cover, 'c');
    const verify = join(project, 'VERIFY.md');
    const stage = (...files) => spawnSync(process.execPath, [join(kit, 'scripts', 'deliver.mjs'), 'demo', '--stage', ...files], { encoding: 'utf8' });

    const id = renderId(video);
    const refused = (text, why) => {
      writeFileSync(verify, text);
      const r = stage('--video', video);
      assert.notEqual(r.status, 0, text);
      assert.match(r.stderr, why);
    };
    const first = stage('--video', video).stderr;
    assert.match(first, new RegExp(`Picture ${id}: <frame times`));
    refused('Codec h264, 30 fps, 12 s\n', /no "Picture \w+:" line/);
    refused(first, /no "Picture \w+:" line/);
    refused(`Picture ${id}: ok\nMissing inputs ${id}: none\n`, /names no frame time/);
    refused(`Picture ${id}: 1 s, clean\n`, /no "Missing inputs \w+:" line/);
    refused('Picture 00000000: 1 s, clean\nMissing inputs 00000000: none\n', /no "Picture \w+:" line/);
    assert.ok(!existsSync(join(kit, 'staging')), 'a refused stage writes nothing');

    const reviewed = `Picture 00000000: 1 s, clean\nPicture ${id}: 1 s, not finished\n- **Picture ${id}:** 1 s and 4 s, the hero is plain boxes\n- **Missing inputs ${id}**: presenter footage\n`;
    writeFileSync(verify, reviewed);
    const passed = stage('--video', video);
    assert.equal(passed.status, 0, passed.stderr);
    assert.match(passed.stdout, /Picture: 1 s and 4 s, the hero is plain boxes/);
    assert.match(passed.stdout, /Missing inputs: presenter footage/);
    writeFileSync(video, 'a second render');
    refused(`${reviewed}Render minutes: 3\n`, /no "Picture \w+:" line/);
    rmSync(verify);
    assert.equal(stage('--cover', cover).status, 0, 'a cover alone needs no picture review');
  } finally {
    rmSync(kit, { recursive: true, force: true });
  }
});
