// End to end: the real command (node cli.js serve) against a stand-in provider on this computer. Every person and number here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'phi-guard-'));
const ROSTER = path.join(TMP, 'patients.json'), RECORD = path.join(TMP, 'record.jsonl');
fs.writeFileSync(ROSTER, JSON.stringify({ people: [{ first: 'Gwendolyn', last: 'Thackeray', ids: ['ZQ4471902'] }, { name: 'Mateo Ibarra-Quintero' }] }));
const RAW = ['Gwendolyn', 'Thackeray', '04/09/1971', '555-0142', '078-05-1120', 'ZQ4471902', 'Ibarra', '12/03/1988', '555-0177'];
const NAME_TOKEN = /\[\[Patient-\d+\]\]/;

let seen = null, replyMode = 'echo';
const sse = (res, events) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); for (const e of events) res.write('event: ' + e.type + '\ndata: ' + JSON.stringify(e) + '\n\n'); res.end(); };
const upstream = http.createServer((req, res) => {
  let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => {
    seen = { url: req.url, headers: req.headers, raw: b, body: b ? JSON.parse(b) : null };
    const tok = (b.match(NAME_TOKEN) || ['[[Patient-404]]'])[0], cut = 5, a = tok.slice(0, cut), z = tok.slice(cut);
    if (replyMode === 'stream') return sse(res, [
      { type: 'message_start', message: { id: 'msg_1', role: 'assistant', content: [] } },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Summary for ' + a } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: z + ' is ready. Ends with [' } },
      { type: 'content_block_stop', index: 0 },
      { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'toolu_1', name: 'Grep', input: {} } },
      { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"pattern":"' + a } },
      { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: z + '"}' } },
      { type: 'content_block_stop', index: 1 },
      { type: 'message_stop' }]);
    if (replyMode === 'openai') return sse(res, [
      { type: 'chunk', choices: [{ index: 0, delta: { content: 'Note for ' + a } }] },
      { type: 'chunk', choices: [{ index: 0, delta: { content: z + ' saved' } }] },
      { type: 'chunk', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }]);
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', content: [{ type: 'text', text: 'Here is the summary for ' + tok + '.' }] }));
  });
});

let gw, base;
test.before(async () => {
  await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
  gw = spawn(process.execPath, ['cli.js', 'serve', '--upstream', 'http://127.0.0.1:' + upstream.address().port, '--port', '0', '--list', ROSTER, '--record', RECORD], { cwd: ROOT });
  base = await new Promise((res, rej) => { let out = ''; const t = setTimeout(() => rej(new Error('the command did not start: ' + out)), 8000);
    gw.stdout.on('data', (d) => { out += d; const m = out.match(/127\.0\.0\.1:(\d+)/); if (m) { clearTimeout(t); res('http://127.0.0.1:' + m[1]); } }); gw.stderr.on('data', (d) => { out += d; }); });
});
test.after(() => { try { gw.kill(); } catch (e) { /* gone */ } upstream.close(); fs.rmSync(TMP, { recursive: true, force: true }); });

const NOTE = 'Gwendolyn Thackeray called. DOB 04/09/1971, cell (415) 555-0142, SSN 078-05-1120, member ID ZQ4471902.';
const CODE = 'for (let i = 0; i < 10; i++) { total += rows[i].amount * 1.0825; } // v2.14.3 on 2026-03-01, port 8787';
const post = async (p, body, headers = {}) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-provider-api-key': 'test-key-not-real', ...headers }, body: JSON.stringify(body) }); return { status: r.status, text: await r.text() }; };
const claudeBody = (text, extra = {}) => ({ model: 'auto[1m]', max_tokens: 100, system: [{ type: 'text', text: 'You are a coding helper. ' + 'Follow the rules. '.repeat(4200) }],
  tools: [{ name: 'Grep', description: 'Search files. Example: member ID lookups.', input_schema: { type: 'object', properties: { pattern: { type: 'string' } } } }],
  messages: [{ role: 'user', content: [{ type: 'text', text }] }], ...extra });

test('a long Claude Code request is passed on, not refused', async () => {
  replyMode = 'echo'; seen = null;
  const body = claudeBody('Why is this slow?\n' + CODE);
  assert.ok(body.system[0].text.length > 60000);
  const r = await post('/v1/messages?beta=true', body);
  assert.equal(r.status, 200, 'the chat was refused: ' + r.text.slice(0, 200));
  assert.ok(seen, 'nothing reached the provider');
  assert.equal(seen.url, '/v1/messages?beta=true');
  assert.equal(seen.body.model, 'auto[1m]');
  assert.equal(seen.headers['x-provider-api-key'], 'test-key-not-real');
  assert.equal(seen.body.system[0].text, body.system[0].text);
  assert.deepEqual(seen.body.tools, body.tools);
  assert.equal(seen.body.messages[0].content[0].text, body.messages[0].content[0].text, 'code was changed');
});

test('patient details leave as stand-ins and come back real', async () => {
  replyMode = 'echo'; seen = null;
  const r = await post('/v1/messages', claudeBody(NOTE));
  assert.equal(r.status, 200, r.text.slice(0, 200));
  for (const v of RAW.slice(0, 6)) assert.ok(!seen.raw.includes(v), 'left this computer: ' + v);
  assert.match(seen.raw, NAME_TOKEN);
  assert.match(seen.raw, /\[\[phone-\d+\]\]/); assert.match(seen.raw, /\[\[ssn-\d+\]\]/); assert.match(seen.raw, /\[\[date-\d+\]\]/); assert.match(seen.raw, /\[\[id-\d+\]\]/);
  assert.equal(JSON.parse(r.text).content[0].text, 'Here is the summary for Gwendolyn Thackeray.');
});

test('the same in Spanish, and last-name-first', async () => {
  replyMode = 'echo'; seen = null;
  await post('/v1/messages', claudeBody('Ibarra-Quintero, Mateo llamó. Fecha de nacimiento 12/03/1988, teléfono 305-555-0177.'));
  for (const v of RAW.slice(6)) assert.ok(!seen.raw.includes(v), 'left this computer: ' + v);
});

test('a stand-in split across streamed pieces is put back whole, in text and in a tool call', async () => {
  replyMode = 'stream'; seen = null;
  const r = await post('/v1/messages', claudeBody(NOTE, { stream: true }));
  assert.equal(r.status, 200);
  const ev = r.text.split('\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6)));
  const text = ev.filter((e) => e.type === 'content_block_delta' && e.index === 0).map((e) => e.delta.text).join('');
  const args = ev.filter((e) => e.type === 'content_block_delta' && e.index === 1).map((e) => e.delta.partial_json).join('');
  assert.equal(text, 'Summary for Gwendolyn Thackeray is ready. Ends with [');
  assert.deepEqual(JSON.parse(args), { pattern: 'Gwendolyn Thackeray' });
  assert.equal(ev[ev.length - 1].type, 'message_stop');
});

test('an OpenAI-style chat stream works the same', async () => {
  replyMode = 'openai'; seen = null;
  const r = await post('/v1/chat/completions', { model: 'example/model', stream: true, messages: [{ role: 'system', content: 'Be brief.' }, { role: 'user', content: NOTE }] });
  assert.equal(r.status, 200);
  for (const v of RAW.slice(0, 6)) assert.ok(!seen.raw.includes(v), 'left this computer: ' + v);
  const ev = r.text.split('\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6)));
  assert.equal(ev.map((e) => (e.choices[0].delta.content || '')).join(''), 'Note for Gwendolyn Thackeray saved');
});

test('the local record has counts only', async () => {
  const rec = fs.readFileSync(RECORD, 'utf8');
  const rows = rec.trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(rows.length >= 4);
  assert.ok(rows.some((x) => x.masks && x.masks.NAME >= 1 && x.masks.PHONE >= 1));
  for (const v of RAW) assert.ok(!rec.includes(v), 'the record holds a real value: ' + v);
});
