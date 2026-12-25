// The patient list is read again before every request. Each case goes through the real command and a stand-in AI service on this computer. Every person here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'phi-live-'));
const HEAD = 'LName,FName,Birthdate,WirelessPhone,ChartNumber\n', DANA = 'Quillfeather,Dana,1971-04-09,5125550142,QF10442\n', OMAR = 'Testwick,Omar,1988-12-03,(512) 555-0177,TW20871\n';
let last = '';
const ai = http.createServer((q, s) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => { last = b; s.writeHead(200, { 'content-type': 'application/json' }); s.end(JSON.stringify({ role: 'assistant', content: [{ type: 'text', text: 'You said: ' + JSON.parse(b).messages[0].content }] })); }); });
test.before(() => new Promise((r) => ai.listen(0, '127.0.0.1', r)));
const running = [];
test.after(() => { running.forEach((g) => g.kill()); ai.close(); fs.rmSync(TMP, { recursive: true, force: true }); });
async function start(list) {
  const g = spawn(process.execPath, ['cli.js', 'serve', '--upstream', 'http://127.0.0.1:' + ai.address().port, '--port', '0', '--list', list], { cwd: ROOT }); running.push(g);
  const url = await new Promise((ok, no) => { let o = ''; const t = setTimeout(() => no(new Error('did not start: ' + o)), 15000); const see = (d) => { o += d; const m = o.match(/127\.0\.0\.1:(\d+)/); if (m) { clearTimeout(t); ok('http://127.0.0.1:' + m[1]); } }; g.stdout.on('data', see); g.stderr.on('data', see); });
  return async (text) => { const r = await fetch(url + '/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages: [{ role: 'user', content: text }] }) }); return { sent: JSON.parse(last).messages[0].content, shown: JSON.parse(await r.text()).content[0].text }; };
}
test('a patient added to the list while the chat is open is covered in the very next message', async () => {
  const f = path.join(TMP, 'a.csv'); fs.writeFileSync(f, HEAD + DANA); const say = await start(f);
  let r = await say('Omar Testwick is new today'); assert.ok(r.sent.includes('Omar Testwick'), 'the check itself is wrong: not on the list yet');
  fs.appendFileSync(f, OMAR);
  r = await say('Omar Testwick and Dana Quillfeather are here'); assert.ok(!/Testwick|Quillfeather/.test(r.sent), 'sent: ' + r.sent); assert.equal(r.shown, 'You said: Omar Testwick and Dana Quillfeather are here');
});
test('a half-written, emptied or missing list never uncovers anyone, and the next good copy is picked up', async () => {
  const f = path.join(TMP, 'b.csv'); fs.writeFileSync(f, HEAD + DANA); const say = await start(f), covered = async (why) => { const r = await say('Dana Quillfeather called'); assert.ok(!r.sent.includes('Quillfeather'), why + ': ' + r.sent); assert.equal(r.shown, 'You said: Dana Quillfeather called'); };
  await covered('at the start');
  fs.writeFileSync(f, 'LName,FNa'); await covered('half written');
  fs.writeFileSync(f, ''); await covered('emptied');
  fs.rmSync(f); await covered('missing');
  fs.writeFileSync(f, HEAD + OMAR); await covered('taken off the list during the chat');
  const r = await say('Omar Testwick called'); assert.ok(!r.sent.includes('Testwick'), 'the good copy was not read: ' + r.sent);
});
test('a listed phone, birth date or chart number is covered in its usual written forms, with no label beside it', async () => {
  const f = path.join(TMP, 'c.csv'); fs.writeFileSync(f, HEAD + DANA + OMAR); const say = await start(f);
  for (const v of ['5125550142', '512-555-0142', '(512) 555-0142', '5125550177', '04/09/1971', '4/9/1971', '1971-04-09', 'April 9, 1971', '12/03/1988', 'QF10442']) { const t = 'see ' + v + ' in the file', r = await say(t); assert.ok(!r.sent.includes(v), v + ' was sent: ' + r.sent); assert.equal(r.shown, 'You said: ' + t); }
  const keep = 'Visit on 11/04/2026, D2740 on tooth 14, $1,240.00, invoice 88213'; assert.equal((await say(keep)).sent, keep);
});
test('the list can be a spreadsheet export: quotes, a byte mark, other column names, extra columns', async () => {
  const f = path.join(TMP, 'd.csv'); fs.writeFileSync(f, '\uFEFF"Last Name","First Name","Notes"\r\n"O\'Marrow, Jr.","Pilar","likes ""early"" times, always"\r\n"Vantreight","Ines",""\r\n'); const say = await start(f);
  const r = await say('Ines Vantreight and Vantreight, Ines'); assert.ok(!r.sent.includes('Vantreight'), r.sent);
});
test('a list that cannot be used at the start says why in plain words and shows nothing from it', () => {
  for (const [body, want] of [['Name of thing,Colour\nDana Quillfeather,blue\n', /first name|last name/i], ['{"people": [Dana Quillfeather', /could not be read/i], [HEAD, /nobody|no patient/i]]) {
    const f = path.join(TMP, 'bad' + Math.abs(body.length) + (body[0] === '{' ? '.json' : '.csv')); fs.writeFileSync(f, body);
    const r = spawnSync(process.execPath, ['cli.js', 'serve', '--upstream', 'http://127.0.0.1:9', '--port', '0', '--list', f], { cwd: ROOT, encoding: 'utf8', timeout: 15000 });
    assert.equal(r.status, 2, 'started anyway'); assert.match(r.stderr, want); assert.ok(!/Quillfeather/.test(r.stdout + r.stderr), 'printed from the list');
  }
});
