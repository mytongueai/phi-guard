// A patient named April or May, and a birth date written with the month. The date must go whole. Found by practice runs. Invented people.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { createMasker } = createRequire(import.meta.url)('../mask.js');
const people = [{ first: 'April', last: 'Goode', dob: '1972-04-14', today: true }, { first: 'Theo', last: 'May', dob: '1986-05-14' }, { first: 'Drew', last: 'Patty', today: true }];
const run = (t) => { const m = createMasker({ people }), out = m.mask(t, {}); assert.equal(m.restore(out), t); return out; };
test('the whole birth date goes, also when the month is somebody\'s name', () => {
  for (const t of ['April Goode (April 14, 1972) seen', 'Theo May, May 14, 1986, recall', 'April Goode. wrong DOB, correct is April 14, 1972. fix it', 'Date of birth: April 14, 1954 for April']) { const out = run(t); assert.ok(!/\b14\b|19\d\d|April|May/.test(out), out); }
});
test('more ways a note speaks of a person in small letters', () => {
  for (const t of ['have drew resubmit it', 'its patty can i come at 4', 'patty tolerated ext well', 'sounds like drew??']) assert.ok(!/drew|patty/.test(run(t)), run(t));
  for (const t of ['drew blood today', 'he drew a line']) assert.equal(run(t), t);
});
