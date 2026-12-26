// A listed patient's first or last name on its own, from the first message, with no schedule. Invented people.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { createMasker } = createRequire(import.meta.url)('../mask.js');
const people = [['Doris', 'Quillfeather'], ['Patricia', 'Ackley'], ['Don', 'Carrier'], ['Will', 'Box'], ['Grace', 'Counts'], ['Mina', 'English'], ['Leticia', 'Cope']].map(([first, last]) => ({ first, last }));
const run = (t) => { const m = createMasker({ people }), out = m.mask(t, {}); assert.equal(m.restore(out), t); return out; };
test('a listed name that is not an everyday word is hidden alone, schedule or not', () => {
  for (const t of ['Doris is running late', 'call patricia back', 'Mrs. Ackley paid', "Leticia's crown is in", 'QUILLFEATHER no show', '— doris']) assert.doesNotMatch(run(t), /doris|patricia|ackley|leticia|quillfeather/i, run(t));
});
test('everyday words stay for somebody who is not on the schedule', () => {
  for (const t of ["Don't forget the form", "please don\u2019t chew on it", 'the carrier denied it', 'Carrier: Aetna', 'distal box is deep', 'Box 12: blank', 'it counts toward the deductible', 'in plain English', 'the parser can cope', 'Will it be ready?', 'Grace period'])
    assert.equal(run(t), t);
});
test("today's patient Don does not hide the word don't", () => {
  const m = createMasker({ people: [{ first: 'Don', last: 'Quillfeather', today: true }] });
  assert.equal(m.mask("Don't bill it. I don't know.", {}), "Don't bill it. I don't know."); assert.doesNotMatch(m.mask("Don's crown. Ask Don.", {}), /Don/);
});
test('two listed people with one first name: each line comes back exactly, and the one just named is the one meant', () => {
  const m = createMasker({ people: [{ first: 'Doris', last: 'Quillfeather' }, { first: 'Doris', last: 'Ackley' }] }), t = 'Doris Ackley called. Doris wants Friday.', out = m.mask(t, {});
  assert.equal(m.restore(out), t); const id = [...out.matchAll(/\[\[Patient-(\d+)/g)].map((x) => x[1]); assert.equal(id.length, 2); assert.equal(id[0], id[1]);
});
