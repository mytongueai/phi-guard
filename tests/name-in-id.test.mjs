// A short last name can also be the first letters of somebody's member number. The number must go whole. Invented people.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { createMasker } = createRequire(import.meta.url)('../mask.js');
for (const today of [false, true])
  test('a member number that starts with a patient\'s name goes whole' + (today ? ', also for somebody coming in today' : ''), () => {
    const people = [{ first: 'Miguel', last: 'Luu', today }, { first: 'Lizzie', last: 'Dunbar', ids: ['LUU588019498'] }];
    for (const t of ['1180\nLUU588019498,Lizzie Dunbar,', 'member ID LUU790877491, start date 12/01', 'Miguel Luu called. member ID LUU790877491 and LUU588019498']) {
      const m = createMasker({ people }), out = m.mask(t, {}); assert.doesNotMatch(out, /588019498|790877491/, out); assert.equal(m.restore(out), t);
    }
  });
