// Strict for today: a name of somebody on today's schedule is always hidden when it is written like a name, even when it is also an everyday word (May, Grace, Frank).
// It may hide an ordinary "May" too. That is the safe side, and it comes back in the reply. Through the real command. Every person here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { service, ROOT } from './helpers.mjs';
const { createMasker } = createRequire(import.meta.url)('../mask.js');
let s; test.before(async () => { s = await service(); }); test.after(() => s.stop());
const TODAY = 'LName,FName\nVantrell,May\nMarrowby,Grace\nBranch,Theo\nQuillfeather,Dana\nLe,Max\n', LIST = TODAY + 'Sorrelby,Frank\n';
const check = (text) => { const r = spawnSync(process.execPath, ['cli.js', 'check', '-', '--list', s.file('strict-all.csv', LIST), '--today', s.file('strict-day.csv', TODAY)], { cwd: ROOT, input: text, encoding: 'utf8', timeout: 20000, env: { ...process.env, HOME: s.tmp } }); assert.equal(r.status, 0, r.stderr); return r.stdout; };
test('a name on today\'s schedule is hidden even when it is an everyday word', () => {
  const out = check('Confirmed: Dan, May, all by text. Hi Grace, your crown is in. "desc":"D1120 May" and GRACE again. May\'s mom called. Two Branchs at 11:00. Mr. Le is here.');
  assert.ok(!/May|Grace|GRACE|Branch|\bLe\b/.test(out), out); assert.ok(out.includes('Confirmed: Dan,'), out);
});
test('typed in small letters it is hidden too, unless the word is an everyday one', () => {
  const out = check('dana is late and quillfeather sr called. we may need a grace period, the branch office said the annual max is met');
  assert.ok(!/dana|quillfeather/.test(out), out); assert.ok(out.includes('we may need a grace period, the branch office said the annual max is met'), out);
});
test('somebody on the list but not on the schedule is treated as before', () => { const out = check('Frank called. To be frank, it hurts.'); assert.ok(out.includes('Frank called. To be frank, it hurts.'), out); });
test('somebody already named in the chat, and put on the schedule later, becomes strict too', async () => {
  const list = s.file('strict-later-all.csv', LIST), day = s.file('strict-later.csv', 'LName,FName\nQuillfeather,Dana\n'), g = spawn(process.execPath, ['cli.js', 'serve', '--upstream', s.address, '--port', '0', '--list', list, '--today', day], { cwd: ROOT });
  try {
    const url = await new Promise((ok, no) => { let o = ''; const see = (d) => { o += d; const m = o.match(/127\.0\.0\.1:(\d+)/); if (m) ok('http://127.0.0.1:' + m[1]); }; g.stdout.on('data', see); g.stderr.on('data', see); g.on('exit', () => no(new Error('stopped: ' + o))); });
    let got = ''; s.answer((b) => { got = JSON.parse(b).messages.map((m) => m.content).join('\n'); return [{ type: 'text', text: 'ok' }]; });
    const say = async (...t) => { await (await fetch(url + '/v1/messages', { method: 'POST', body: JSON.stringify({ messages: t.map((content) => ({ role: 'user', content })) }) })).text(); return got; };
    assert.ok(!(await say('Grace Marrowby called.')).includes('Marrowby'));
    fs.appendFileSync(day, 'Marrowby,Grace\n'); const out = await say('Grace Marrowby called.', 'Is Grace here yet?'); assert.ok(!out.includes('Grace'), out);
  } finally { g.kill(); s.answer(null); }
});
test('what was hidden comes back exactly', () => {
  const people = [{ first: 'May', last: 'Vantrell', today: true }, { first: 'Dana', last: 'Quillfeather', today: true }], t = 'May 5 works. MAY and dana, Dana\'s, may it be.', m = createMasker({ people }), out = m.mask(t, {});
  assert.ok(!/May|MAY|[Dd]ana/.test(out), out); assert.ok(out.endsWith('may it be.'), out); assert.equal(m.restore(out), t);
});
