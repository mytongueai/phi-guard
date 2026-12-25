// People who share a last name, written side by side. Every part of every listed name must be gone, and the text must come back exactly. Invented people.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { createMasker } = createRequire(import.meta.url)('../mask.js');
const people = [{ first: 'Dana', last: 'Quillfeather', preferred: ['Dee'] }, { first: 'Marlow', last: 'Quillfeather' }, { first: 'Rosa', last: 'Quillby' }, { first: 'Rosa', last: 'Leetest' }];
const PARTS = /Dana|Dee|Marlow|Quillfeather|Rosa|Quillby|Leetest/;
test('relatives listed with commas between them', () => {
  for (const t of ['Dana Quillfeather, Marlow Quillfeather', 'Dee Quillfeather, Dana Quillfeather, Marlow Quillfeather are here', 'Quillfeather, Dana, Quillfeather, Marlow', 'Quillby, Rosa Leetest', 'Leetest, Rosa Quillby, Dana Quillfeather', 'Dana Quillfeather,Marlow Quillfeather', 'Dana Quillfeather\nQuillfeather, Marlow Quillfeather']) {
    const m = createMasker({ people }), out = m.mask(t, {}); assert.ok(!PARTS.test(out), 'left in: ' + out); assert.equal(m.restore(out), t);
  }
});
test('a person and their preferred name get the same number', () => {
  const m = createMasker({ people }); assert.equal(m.mask('Dana Quillfeather goes by Dee Quillfeather', {}), '[[Patient-1]] goes by [[Patient-1.2]]');
});
