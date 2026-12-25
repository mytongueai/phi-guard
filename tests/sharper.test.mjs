// Toll-free numbers belong to companies, and a name that is an everyday word is told apart in small letters by the words around it. Through the real command. Invented people.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { service, ROOT } from './helpers.mjs';
let s; test.before(async () => { s = await service(); }); test.after(() => s.stop());
const DAY = 'LName,FName\nVantrell,May\nMarrowby,Joy\nLarkspur,Will\nBill,Dana\nOdell,Mark\n', LIST = 'LName,FName,WirelessPhone\nVantrell,May,8005550199\nMarrowby,Joy,\nLarkspur,Will,\nBill,Dana,\nOdell,Mark,\nHollowell,Grace,\n';
const say = (t) => { const r = spawnSync(process.execPath, ['cli.js', 'check', '-', '--list', s.file('sharp.csv', LIST), '--today', s.file('sharp-day.csv', DAY)], { cwd: ROOT, input: t, encoding: 'utf8', timeout: 20000, env: { ...process.env, HOME: s.tmp } }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
test('a toll-free company number stays, a patient\'s number goes, even a toll-free one on the list', () => {
  const out = say('Delta 800-555-0142 or (888) 555-0176 or 1-877-555-0133. Patient cell 512-555-0142. May is at 800-555-0199.');
  for (const x of ['800-555-0142', '(888) 555-0176', '1-877-555-0133']) assert.ok(out.includes(x), x + ' was hidden: ' + out);
  assert.ok(!/512-555-0142|800-555-0199/.test(out), out);
});
test('small letters: hidden when the words around it speak of a person', () => {
  for (const [t, w] of [['text will the lab is late', 'will'], ['will called about the crown', 'will'], ["may's crown is in", 'may'], ['mark wants to reschedule', 'mark'], ['hi may, see you friday', 'may'], ['is that for will or his dad', 'will'], ['{"first":"mark","op":2}', 'mark'], ['mrs. bill is upset', 'bill'], ['next in line is joy', 'joy'], ['joy', 'joy']]) {
    const out = say(t); assert.ok(!new RegExp('\\b' + w + '\\b').test(out), 'left in: ' + out);
  }
});
test('small letters: left alone when it is an ordinary word', () => {
  for (const t of ['we will call you back', 'you may need a crown', 'the bill is due friday', 'send the bill to the plan', 'mark it paid and close the claim', 'it will be ready, may take a week', 'please mark the chart', 'a bill was sent', 'grace period ends friday', 'grace called']) assert.ok(say(t).includes(t), 'changed: ' + say(t));
});
