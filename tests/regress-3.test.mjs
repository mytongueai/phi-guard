// Findings from the third blind review (2026-12-24), each through the real command with a stand-in provider. Invented people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
const need = createRequire(import.meta.url), { createMasker } = need('../mask.js'), { maskRequest } = need('../proxy.js');
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-r3-'));
const PEOPLE = [{ name: 'Dana Quillfeather' }, { name: 'Omar Testwick' }, { name: 'Quillby, Rosa' }, { name: 'Ana Leetest' }, { name: 'Ana Leetest Parkmoor' }, { name: 'Dee "Dot" Marlowefield' }];
const quiet = [];
async function rig(people = { people: PEOPLE }) {
  const st = { reqs: [], reply: null };
  const s = http.createServer((q, p) => { const c = []; q.on('data', (x) => c.push(x)); q.on('end', () => { const b = Buffer.concat(c).toString(); st.reqs.push({ b, headers: q.headers }); (st.reply || ((res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end('{"ok":1}'); }))(p, b); }); });
  await new Promise((r) => s.listen(0, '127.0.0.1', r)); st.upstream = 'http://127.0.0.1:' + s.address().port;
  const rf = path.join(TMP, 'p' + s.address().port + '.json'); fs.writeFileSync(rf, JSON.stringify(people));
  const g = spawn(process.execPath, ['cli.js', 'serve', '--upstream', st.upstream, '--port', '0', '--list', rf], { cwd: ROOT });
  quiet.push(() => { g.kill(); s.close(); s.closeAllConnections(); });
  st.url = await new Promise((res, rej) => { let out = ''; const t = setTimeout(() => rej(new Error('did not start: ' + out)), 8000); const f = (d) => { out += d; const m = out.match(/127\.0\.0\.1:(\d+)/); if (m) { clearTimeout(t); res('http://127.0.0.1:' + m[1]); } }; g.stdout.on('data', f); g.stderr.on('data', f); });
  st.post = async (body, p = '/v1/messages') => { const r = await fetch(st.url + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, text: await r.text() }; };
  st.user = async (text) => { const r = await st.post({ model: 'm', messages: [{ role: 'user', content: text }] }); return JSON.parse(st.last()).messages[0].content; };
  st.last = () => st.reqs[st.reqs.length - 1].b;
  st.toolReply = (json, name = 'Write') => { st.reply = (res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); const ev = [{ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 't', name, input: {} } }]; for (let i = 0; i < json.length; i += 5) ev.push({ type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: json.slice(i, i + 5) } }); ev.push({ type: 'content_block_stop', index: 0 }); for (const e of ev) res.write('event: ' + e.type + '\ndata: ' + JSON.stringify(e) + '\n\n'); res.end(); }; };
  st.args = (t) => t.split('\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6))).map((e) => (e.delta && e.delta.partial_json) || '').join('');
  // what the model received, sent straight back inside a tool call that runs on this computer
  st.trip = async (text) => { st.reply = null; const sent = await st.user(text); st.toolReply(JSON.stringify({ content: sent })); const r = await st.post({ model: 'm', messages: [{ role: 'user', content: text }] }); st.reply = null; return { sent, back: JSON.parse(st.args(r.text)).content }; };
  return st;
}
test.after(() => { for (const q of quiet) q(); fs.rmSync(TMP, { recursive: true, force: true }); });
const without = (s, vals, what) => { for (const v of vals) assert.ok(!s.includes(v), what + ' carried: ' + v + '\n' + s.slice(0, 400)); };

test('pictures and files go through byte for byte, in the Codex and the Claude form', async () => {
  const st = await rig(); let s = crypto.createHash('sha512').update('x').digest('base64'); for (let i = 0; s.length < 300000; i++) s += crypto.createHash('sha512').update(String(i)).digest('base64').replace(/=/g, '');
  s = s.slice(0, 5000) + 'mRn9ldA82/chart+44718229/MRN/77123401+' + s.slice(5000);
  const url = 'data:image/png;base64,' + s;
  await st.post({ model: 'm', input: [{ role: 'user', content: [{ type: 'input_image', image_url: url }, { type: 'input_file', file_data: s }, { type: 'input_text', text: 'see ![a](' + url + ') chart number 77123402' }] }, { type: 'image_generation_call', result: s }] }, '/responses');
  const b = JSON.parse(st.last()); assert.ok(b.input[0].content[0].image_url === url, 'the picture was changed'); assert.ok(b.input[0].content[1].file_data === s, 'the file was changed'); assert.ok(b.input[1].result === s, 'the made picture was changed');
  assert.ok(b.input[0].content[2].text.includes(url), 'the picture inside text was changed'); assert.ok(!st.last().includes('77123402'));
});
test('more ways a birth date, a phone, a chart number and a name are written', async () => {
  const st = await rig(), E = '\u001b';
  for (const [t, v] of [['"patientDob": "1961-03-04"', '1961-03-04'], ['patientDOB: 03/04/1961', '03/04/1961'], ['born March 4th, 1961', '1961'], ['DOB - 4-Mar-1961', 'Mar-1961'], ['chart number 4471', '4471'], ['Chart #: 4472', '4472'], ['MRN 8812', '8812'], ['call 512-555-0142x12', '512-555'], ['tel.512-555-0143', '512-555'], [E + '[32m512-555-0144' + E + '[0m', '512-555'], [E + '[1mDana Quillfeather' + E + '[0m', 'Quillfeather'], ['{"a":"phone\\u00a0512-555-0145"}', '512-555'], ['the Dana Quillfeathers crown', 'Quillfeather']]) { const { sent, back } = await st.trip(t); without(sent, [v], t); assert.equal(back, t); }
});
test('a short chart number the guard put back stays out of every kind of later Codex call', async () => {
  const st = await rig();
  await st.post({ model: 'm', input: [{ role: 'user', content: 'chart number 44718' }, { type: 'custom_tool_call', call_id: 'a', name: 'apply_patch', input: '+ note for 44718' }, { type: 'local_shell_call', call_id: 'b', action: { type: 'exec', command: ['grep', '44718', 'x'] } }] }, '/responses');
  without(st.last(), ['44718'], 'the later calls');
});
test('ordinary code is not caught up: a constant, a visit date, and a very long whole number', async () => {
  const st = await rig(); const code = 'const MAX_PATIENT = 100000;\nsetTimeout(f, 100000); // 100000.5';
  assert.ok((await st.user(code)).endsWith('setTimeout(f, 100000); // 100000.5'));
  assert.equal(await st.user('open the patient 2024-01-15 export, released="2024-01-15"'), 'open the patient 2024-01-15 export, released="2024-01-15"');
  const big = '{"messages":[{"role":"assistant","content":[{"type":"tool_use","id":"t","name":"X","input":{"n":1234567890123456789}}]}]}';
  st.reply = (res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(big); };
  const r = await fetch(st.url + '/v1/messages', { method: 'POST', body: big }); assert.ok(st.last().includes('1234567890123456789'), 'changed on the way out'); assert.ok((await r.text()).includes('1234567890123456789'), 'changed on the way back');
});
test('a large patient list and long exports do not hold up a chat', () => {
  const L = 'abcdefghijklmnopqrstuvwxyz', w = (i, k) => { let x = i * 7919 + 13, s = ''; for (let j = 0; j < k; j++) { s += L[x % 26]; x = Math.floor(x / 26) + (i + 1) * (j + 3); } return s[0].toUpperCase() + s.slice(1); };
  const people = Array.from({ length: 5000 }, (_, i) => ({ name: w(i, 6) + ' ' + w(i * 31 + 5, 8), ids: ['QX' + (1000000 + i)] })), m = createMasker({ people }), time = (text) => { const t = process.hrtime.bigint(); const out = maskRequest(JSON.stringify({ messages: [{ role: 'user', content: text }] }), m, {}); return [Number(process.hrtime.bigint() - t) / 1e6, out]; };
  const filler = 'const total = rows.map((r) => r.amount * 1.0825).join(" on 2026-03-01");\n'.repeat(13000);
  const [a, out] = time(people.map((p) => p.name + ' QX').join('\n') + filler); assert.ok(a < 3000, '5,000 names in 1 MB took ' + Math.round(a) + ' ms'); for (const p of people.slice(0, 200)) assert.ok(!out.includes(p.name));
  const [b] = time(Array.from({ length: 40000 }, (_, i) => '312-' + String(200 + (i % 700)) + '-' + String(i % 10000).padStart(4, '0')).join('\n')); assert.ok(b < 3000, '40,000 phone numbers took ' + Math.round(b) + ' ms');
  const [c] = time('mrn'.repeat(100000) + '1'); assert.ok(c < 3000, 'a hostile line took ' + Math.round(c) + ' ms');
});
