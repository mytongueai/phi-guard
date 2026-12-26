// The helper reads code too. Pieces of a checksum are not phone numbers, and the short words programmers use are not people.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { strangers } = createRequire(import.meta.url)('../helper.js');
const see = (t, p) => strangers(t, [...t.matchAll(/[\p{L}\p{N}]+/gu)].map((x) => ({ from: x.index, to: x.index + x[0].length, ids: [1, 2], score: Float64Array.from([p, 0, 0, 0, 0, 0]) }))).map((x) => t.slice(x.from, x.to));
test('digits inside a checksum are not a phone number, a real one next to letters is', () => {
  assert.deepEqual(see('sha a3f95428673535bc09de77aa1c02b4d8e6f1', 0), []); assert.deepEqual(see('2 ** 32 is 4294967296', 0), []);
  assert.deepEqual(see('cell3125550144', 0), ['3125550144']);
});
test('short words from code are not people', () => { assert.deepEqual(see('opts, el, args, ctx, req, mcp and Claude Code', 0.4), []); });
