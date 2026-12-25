// More places a name in small letters stands alone. Found on practice notes, before the sealed test. Invented people.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { createMasker } = createRequire(import.meta.url)('../mask.js');
const people = [['Gene', 'Friend'], ['Drew', 'Yang'], ['Frank', 'Cotton'], ['Grace', 'Wheeler'], ['Penny', 'Blank'], ['Patty', 'Strong']].map(([first, last]) => ({ first, last, today: true }));
const run = (t) => { const m = createMasker({ people }), out = m.mask(t, {}); assert.equal(m.restore(out), t); return out; };
test('a name in small letters: sign-offs, starts of sentences, name fields and callbacks', () => {
  for (const t of ['give away my chair\n— grace', 'claim downgraded to D2160. gene prefers mornings', 'grace period ends friday. if drew pays by june', "WHERE last_name='friend' AND dob='x'", '{"filed_under":"cotton"}',
    'ill call yang in the am', 'CALLBACK: ask for wheeler', 'anything else, penny?', 'we wish patty the best', 'last_name = "strong"', 'patient_name: blank'])
    assert.doesNotMatch(run(t).replace('grace period', ''), /\b(?:grace|gene|drew|friend|cotton|yang|wheeler|penny|patty|strong|blank)\b/, run(t));
});
test('and still not when it is an ordinary word', () => {
  for (const t of ['a grace period applies', 'grace period ends friday', 'drew blood today', 'frank discussion about cost', 'leave it blank', 'cotton roll placed', '{"status":"blank"}', 'a friend referred them', 'gene therapy', 'strong gag reflex', 'cotton rolls'])
    assert.equal(run(t), t);
});
