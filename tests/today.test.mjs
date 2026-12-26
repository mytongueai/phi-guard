// Today's schedule: the patients coming in count as already named, so a first name alone is covered from the first message. Through the real command. Every person here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { service, ROOT } from './helpers.mjs';
let s; test.before(async () => { s = await service(); }); test.after(() => s.stop());
const LIST = 'LName,FName\nVantrell,Theo\nQuillfeather,Dana\nMarrowby,Joy\nTilford,Grace\nOstrander,Hope\n';
const check = (text, args) => spawnSync(process.execPath, ['cli.js', 'check', '-', ...args], { cwd: ROOT, input: text, encoding: 'utf8', timeout: 20000, env: { ...process.env, HOME: s.tmp } });
test('a first name alone is covered from the first message for somebody on today\'s schedule, and only for them', () => {
  const list = s.file('all.csv', LIST), today = s.file('today.csv', 'Time,Patient\n9:00,"Vantrell, Theo"\n9:30,"Walkin, Ines"\n10:00,"Marrowby, Joy"\n');
  // Since 0.3.0 a listed name that is no everyday word is hidden without a schedule too. The schedule decides for everyday words like Joy and Grace.
  const plain = check('Joy is running late.', ['--list', list]); assert.ok(plain.stdout.includes('Joy'), 'the check itself is wrong: it was covered without the schedule');
  const r = check('Theo is running late. Ines called. Joy is here. Grace from the lab dropped off a case. A joy to see.', ['--list', list, '--today', today]);
  assert.equal(r.status, 0, r.stderr); assert.ok(!/Theo|Ines|Joy/.test(r.stdout), r.stdout); assert.ok(r.stdout.includes('Grace from the lab') && r.stdout.includes('A joy to see'), r.stdout);
});
test('somebody put on the schedule while the chat is open is covered in the next message, and a broken copy uncovers nobody', async () => {
  const list = s.file('all2.csv', LIST), today = s.file('today2.csv', 'LName,FName\nVantrell,Theo\n'), g = spawn(process.execPath, ['cli.js', 'serve', '--upstream', s.address, '--port', '0', '--list', list, '--today', today], { cwd: ROOT });
  try {
    const url = await new Promise((ok, no) => { let o = ''; const see = (d) => { o += d; const m = o.match(/127\.0\.0\.1:(\d+)/); if (m) ok('http://127.0.0.1:' + m[1]); }; g.stdout.on('data', see); g.stderr.on('data', see); g.on('exit', () => no(new Error('stopped: ' + o))); });
    let got = ''; s.answer((b) => { got = JSON.parse(b).messages[0].content; return [{ type: 'text', text: 'ok' }]; });
    const say = async (t) => { await (await fetch(url + '/v1/messages', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'user', content: t }] }) })).text(); return got; };
    assert.equal(await say('Hope is early'), 'Hope is early'); assert.ok(!(await say('Theo is late')).includes('Theo'));
    fs.appendFileSync(today, 'Ostrander,Hope\n'); assert.ok(!(await say('Hope is early')).includes('Hope'), got);
    fs.writeFileSync(today, 'half'); assert.ok(!(await say('Hope and Theo')).match(/Hope|Theo/), got);
  } finally { g.kill(); s.answer(null); }
});
test('a schedule that cannot be read says so and starts nothing', () => { const r = check('x', ['--today', path.join(s.tmp, 'none.csv')]); assert.equal(r.status, 2); assert.match(r.stderr, /schedule/i); });
