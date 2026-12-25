// A first or a last name on its own. It is covered when the guard has reason to believe it is the patient: the other half stands close by, or that patient was already named in this chat. Invented people.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const need = createRequire(import.meta.url), { createMasker } = need('../mask.js'), { maskRequest } = need('../proxy.js');
const people = [{ first: 'Dana', last: 'Quillfeather' }, { first: 'Will', last: 'Marrowick' }, { first: 'Pilar', last: 'De La Vance' }, { first: 'Mina', last: 'Hope' }];
const send = (m, ...turns) => JSON.parse(maskRequest(JSON.stringify({ messages: turns.map((content, i) => ({ role: i % 2 ? 'assistant' : 'user', content })) }), m, {})).messages.map((x) => x.content);
test('first and last name in separate fields, the way practice software writes them', () => {
  for (const t of ['{"PatNum":812,"LName":"Quillfeather","FName":"Dana","MiddleI":"R"}', '{\n  "LName": "QUILLFEATHER",\n  "FName": "DANA"\n}', '| Dana | Quillfeather | 14 |', '"Quillfeather","Dana","2026-11-04"', "lname='Quillfeather' AND fname='Dana'", 'First: Dana\nLast: Quillfeather', '{"LName":"De La Vance","Preferred":"","FName":"Pilar"}', '{"LName":"Hope","FName":"Mina"}']) {
    const m = createMasker({ people }), out = m.mask(t, {}); assert.ok(!/Dana|Quillfeather|Pilar|Vance|Mina|Hope/i.test(out), 'left in: ' + out); assert.equal(m.restore(out), t);
  }
});
test('once a patient was named, the first name or the last name alone is covered too, before and after', () => {
  const m = createMasker({ people }), t = ['Dana is upset about the bill', 'Which Dana?', 'Dana Quillfeather. Ms. Quillfeather paid, and Dana\'s husband called.'], out = send(m, ...t);
  assert.ok(!/Dana|Quillfeather/.test(out.join(' ')), 'left in: ' + out.join(' / ')); assert.deepEqual(out.map((x) => m.restore(x)), t); assert.match(out[0], /\[\[Patient-1/);
});
test('everyday words and people nobody named are left alone', () => {
  const m = createMasker({ people }), out = send(m, 'Will Marrowick called. He will call back. Will it be ready? I hope so. Will do.', '', 'Mina Hope is here. Hope this helps. Pilar from the lab dropped off a case.');
  assert.ok(!/Marrowick|Mina/.test(out.join(' '))); assert.ok(out[0].endsWith('He will call back. Will it be ready? I hope so. Will do.'), out[0]); assert.ok(out[2].endsWith('Hope this helps. Pilar from the lab dropped off a case.'), out[2]);
  const n = createMasker({ people }), code = 'const dana = quill(feather); // Dana wrote this'; assert.equal(n.mask(code, {}), code);
});
