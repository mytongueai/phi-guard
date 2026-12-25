// Findings from the second blind review (2026-12-24), each through the real command with a stand-in provider. Invented people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-r2-'));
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

test('a detail right after the word patient, chart or member is swapped once and comes back', async () => {
  const st = await rig();
  for (const text of ['Please email patient Dana Quillfeather today', 'Patient: 312-555-0142', 'patient 900-12-3456', 'member Omar Testwick, chart 312-555-0143']) {
    const { sent, back } = await st.trip(text);
    without(sent, ['Quillfeather', 'Testwick', '555-014', '900-12'], 'the request'); assert.ok(!/\[\[\[|\]\]\]/.test(sent), 'swapped twice: ' + sent); assert.equal(back, text);
  }
});
test('a birth date and a member number stay out on later turns, without their word beside them', async () => {
  const st = await rig(); await st.user('DOB: 03/04/1980, member id ZQX1234567, cell 312-555-0149');
  await st.post({ model: 'm', messages: [{ role: 'user', content: 'DOB: 03/04/1980, member id ZQX1234567' }, { role: 'assistant', content: [{ type: 'text', text: 'I will search for ZQX1234567 (03/04/1980).' }, { type: 'tool_use', id: 't', name: 'Grep', input: { query: 'ZQX1234567', d: '03/04/1980' } }] }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't', content: 'out/ZQX1234567.txt\nfile-312-555-0149.txt tel_312-555-0148' }] }] });
  without(st.last(), ['ZQX1234567', '03/04/1980', '555-0149', '555-0148'], 'turn 2');
  assert.equal(await st.user('build 555014912 and 103/04/19801'), 'build 555014912 and 103/04/19801');
});
test('every field and key inside a tool call is read, also for Codex', async () => {
  const st = await rig(); const inp = { name: 'Dana Quillfeather', id: '312-555-0142', url: 'x/Dana Quillfeather', data: '900-12-3456', role: 'Omar Testwick', metadata: { type: 'Omar Testwick' }, answers: { 'Call Dana Quillfeather at 312-555-0142?': 'yes' }, dob: '05/06/1971', member_id: 'ABE1234567' };
  const bad = ['Quillfeather', 'Testwick', '555-0142', '900-12', '05/06/1971', 'ABE1234567'];
  await st.post({ model: 'm', messages: [{ role: 'assistant', content: [{ type: 'tool_use', id: 'toolu_9', name: 'create_contact', input: inp }] }] });
  without(st.last(), bad, 'the tool call'); const b = JSON.parse(st.last()).messages[0].content[0]; assert.equal(b.id, 'toolu_9'); assert.equal(b.name, 'create_contact'); assert.ok(b.input.name && b.input.metadata.type);
  await st.post({ model: 'm', input: [{ type: 'function_call', call_id: 'c1', name: 'create_contact', arguments: JSON.stringify(inp) }] }, '/responses');
  without(st.last(), bad, 'the Codex call'); JSON.parse(JSON.parse(st.last()).input[0].arguments);
});
test('details after an escaped line break are read', async () => {
  const st = await rig(); const inner = 'Seen today\nDana Quillfeather\n312-555-0142\n900-12-3456\n\tOmar Testwick';
  await st.post({ model: 'm', input: [{ type: 'function_call', call_id: 'c', name: 'shell', arguments: JSON.stringify({ command: ['bash', '-lc', 'cat <<X\n' + inner + '\nX'] }) }, { type: 'function_call_output', call_id: 'c', output: JSON.stringify({ output: inner }) }] }, '/responses');
  without(st.last(), ['Quillfeather', 'Testwick', '555-0142', '900-12'], 'the Codex turn');
  without(await st.user('{"note":' + JSON.stringify(inner) + '}'), ['Quillfeather', 'Testwick', '555-0142', '900-12'], 'the log line');
});
test('a restored value never breaks the tool call it lands in', async () => {
  const st = await rig();
  for (const text of ['a 312\t555\t0142 b', 'x 312\n555\n0143 y', 'born March\n5, 1980 ok', 'for Dee "Dot" Marlowefield here']) { const { back } = await st.trip(text); assert.equal(back, text); }
  const sent = await st.user('for Dee "Dot" Marlowefield here');
  st.reply = (res) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ output: [{ type: 'function_call', name: 'shell', arguments: JSON.stringify({ c: sent }) }] })); };
  assert.equal(JSON.parse(JSON.parse((await st.post({ model: 'm', input: 'hi' }, '/responses')).text).output[0].arguments).c, 'for Dee "Dot" Marlowefield here');
});
test('each written form of a name comes back exactly as written', async () => {
  const st = await rig();
  for (const text of ['QUILLFEATHER, DANA', 'Dana Quillfeather', 'Quillfeather, Dana', 'Dana  Quillfeather', 'const x="dana quillfeather"', 'QUILLFEATHER, DANA and Dana Quillfeather']) { const { sent, back } = await st.trip(text); without(sent.toLowerCase(), ['quillfeather'], 'the request'); assert.equal(back, text); }
});
test('stand-in text already in a file stays that text and never becomes a person', async () => {
  const st = await rig(); await st.user('Dana Quillfeather 312-555-0142');
  const { back } = await st.trip('expect(out).toBe("[[phone-1]] [[Patient-1]]")'); assert.equal(back, 'expect(out).toBe("[[phone-1]] [[Patient-1]]")');
  // a web lookup keeps its stand-in in the chat history, and that one is the guard's own
  await st.post({ model: 'm', messages: [{ role: 'assistant', content: [{ type: 'tool_use', id: 't', name: 'WebSearch', input: { query: '[[Patient-1]]' } }] }] });
  assert.equal(JSON.parse(st.last()).messages[0].content[0].input.query, '[[Patient-1]]');
});
test('common field names and plain wording for a birth date or a member number', async () => {
  const st = await rig();
  for (const [t, v] of [['"date_of_birth": "03/06/1981"', '03/06/1981'], ['"patient_dob": "03/07/1981"', '03/07/1981'], ['birth_date=1981-03-08', '1981-03-08'], ['DOB is 03/09/1981', '03/09/1981'], ['"member_id": "ABE1234561"', 'ABE1234561'], ['chart_number: 77123401', '77123401'], ['Member ID is ABE1234562', 'ABE1234562']]) without(await st.user(t), [v], t);
});
test('a reply cut off by the provider is an error, not an empty success or a clean end', async () => {
  const st = await rig();
  st.reply = (res) => { res.writeHead(200, { 'content-type': 'application/json', 'content-length': 500 }); res.write('{"half":'); setTimeout(() => res.destroy(), 30); };
  const r = await st.post({ model: 'm', messages: [] }).catch(() => ({ status: 0 })); assert.notEqual(r.status, 200);
  st.reply = (res) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); res.write('data: {"type":"content_block_delta","index":0,"delta":{"type":"text_delta","text":"half"}}\n\n'); setTimeout(() => res.destroy(), 30); };
  await assert.rejects(st.post({ model: 'm', messages: [] }));
});
test('patient list shapes: a bare array, last name first, the longer name wins, and a list with nobody in it is refused at start', async () => {
  const st = await rig(PEOPLE);
  without(await st.user('Rosa Quillby came in'), ['Quillby'], 'last name first'); without(await st.user('Ana Leetest Parkmoor came in'), ['Parkmoor', 'Leetest'], 'the longer name');
  const f = path.join(TMP, 'none.json'); fs.writeFileSync(f, '{"patients":[{"colour":"Dana Quillfeather"}]}');
  const r = spawnSync(process.execPath, ['cli.js', 'serve', '--upstream', 'http://127.0.0.1:9', '--port', '0', '--list', f], { cwd: ROOT, timeout: 5000, encoding: 'utf8' });
  assert.equal(r.status, 2, 'it started with an empty list'); assert.ok(!(r.stdout + r.stderr).includes('Dana'));
});
