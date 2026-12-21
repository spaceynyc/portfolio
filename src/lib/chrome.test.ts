// node --test src/lib/chrome.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import { relief } from './chrome.ts';

test('a horizontal bar inflates into a tube', () => {
  const w = 80, h = 60, a = new Uint8Array(w * h);
  for (let y = 20; y < 41; y++) for (let x = 10; x < 70; x++) a[y * w + x] = 255;
  const r = relief(a, w, h);
  const at = (x: number, y: number) => r.subarray((y * w + x) * 4, (y * w + x) * 4 + 4);
  assert.ok(at(40, 30)[2] > 0.95, 'crest is highest');
  assert.ok(Math.abs(at(40, 30)[1]) < 0.05, 'crest faces the viewer');
  assert.ok(at(40, 22)[1] > 0.4, 'top edge faces up');
  assert.ok(at(40, 38)[1] < -0.4, 'bottom edge faces down');
  assert.equal(at(2, 2)[3], 0, 'outside is empty');
  assert.ok(r.every(Number.isFinite));
});
