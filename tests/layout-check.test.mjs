import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLayout } from '../scripts/layout-check.mjs';

const rules = (elements, safe) => checkLayout({ width: 1080, height: 1920, elements }, safe).map(f => `${f.id}:${f.rule}${f.exception ? ':x' : ''}`).sort();

test('a layout on the template has no flags', () => {
  assert.deepEqual(rules([
    { id: 'eyes', kind: 'eyes', y: 660 },
    { id: 'cap', kind: 'text', box: [160, 990, 760, 120] },
    { id: 'top', kind: 'image', box: [300, 230, 480, 180] },
    { id: 'low', kind: 'image', box: [300, 1170, 480, 300] },
  ]), []);
});

test('each rule flags its own fault, and an exception keeps its reason', () => {
  assert.deepEqual(rules([
    { id: 'eyes', kind: 'eyes', y: 400 },
    { id: 'low-cap', kind: 'text', box: [160, 1450, 760, 100] },
    { id: 'high-cap', kind: 'text', box: [160, 500, 760, 100] },
    { id: 'logo', kind: 'image', box: [960, 1200, 100, 100], exception: 'sting' },
    { id: 'cta', kind: 'text', box: [160, 1700, 760, 100] },
  ]), ['cta:description', 'cta:text-low', 'eyes:eye-line', 'high-cap:text-band', 'logo:buttons:x', 'logo:edge:x', 'logo:image-slot:x', 'low-cap:text-low']);
});

test('the platform layer flags the lower slot that the reel template allows', () => {
  assert.deepEqual(rules([{ id: 'low', kind: 'image', box: [300, 1170, 480, 300] }], { top: 270, bottom: 670, left: 65, right: 230 }), ['low:platform']);
});
