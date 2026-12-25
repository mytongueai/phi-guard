// Found by an outside review before the sealed test. Everyday words stay readable, IDs and names next to a birth date go whole. Invented people.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { createMasker } = createRequire(import.meta.url)('../mask.js');
const day = (first, last) => ({ first, last, today: true });
const people = [day('Will', 'Ostrander'), day('May', 'Lindqvist'), day('Mark', 'Tellez'), day('Bill', 'Okafor'), day('Grace', 'Whitcomb'), day('Theo', 'Her'), day('Nina', 'Current'), day('Omar', 'Cash'), day('Lena', 'Crown')];
const run = (t, p = people) => { const m = createMasker({ people: p }), out = m.mask(t, {}); assert.equal(m.restore(out), t); return out; };
test('ordinary office words stay, also when a patient today has that name', () => {
  for (const t of ['patient will need a crown on 14', 'pt will call to schedule', 'pt may have sensitivity for a few days', 'patient may eat after 2 hours', 'recare due: june, may, july',
    'schedule recall for may', 'we have may openings', 'mom will drop him off', 'text will follow', 'call will be returned', 'bill was sent to insurance', 'bill paid in full', 'bill is due friday',
    "the bill's paid", 'waiting for bill from lab', '{"bill": 120.00}', '{"grace":30}', 'SELECT id, mark, total FROM t', 'paid with cash', 'pt for crown #30', 'call her tomorrow', 'for her crown',
    'estimate for current year', 'status:         grace             period', 'dad may pick up the form']) assert.equal(run(t), t);
});
test('the same words are hidden when they are the person', () => {
  for (const [t, w] of [['text will about his crown', 'will'], ['call will back', 'will'], ['ask may to come at 3', 'may'], ["bill's crown is ready", 'bill'], ['bill called about his bite', 'bill'], ['mark wants a call', 'mark'],
    ['remind grace about friday', 'grace'], ['pt: will', 'will'], ['mr cash is here', 'cash'], ['sounds like may??', 'may'], ['tell will we moved it', 'will'], ['mark is here', 'mark']]) assert.ok(!new RegExp(`\\b${w}\\b`).test(run(t)), `${t} -> ${run(t)}`);
});
test('an ID that holds the birth date goes whole', () => {
  const p = [{ first: 'Dana', last: 'Quill', dob: '1972-04-14', ids: ['19720414-02'] }];
  for (const t of ['member id 04141972A7', '{"member_id":"04141972A7"}', 'Chart number: 19720414-02', 'MRN: 4-14-1972-88', 'subscriber id 04141972XQ9', 'policy #ZX-4-14-72-55Q']) assert.doesNotMatch(run(t, p), /A7|-02|-88|XQ9|55Q|ZX/);
});
test('a name written before its month surname goes with the date', () => {
  const p = [{ first: 'Grace', last: 'May', dob: '1948-05-26' }, { first: 'Jan', last: 'May', dob: '1941-01-21' }];
  assert.doesNotMatch(run('DOB check: Grace, May 26, 1948', p), /Grace|May|26|1948/);
  assert.doesNotMatch(run('seen: May. Jan 21 1941', p), /May|Jan|21|1941/);
});
