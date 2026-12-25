// Findings from the first blind review (2026-12-22), each through the real command with a stand-in provider. Invented people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import zlib from 'node:zlib';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-r1-'));
fs.writeFileSync(path.join(TMP, 'p.json'), JSON.stringify({ people: [{ first: 'Gwendolyn', last: 'Thackeray' }] }));
const NOTE = 'Gwendolyn Thackeray, cell 415-555-0142, SSN 078-05-1120.';
const REAL = ['Gwendolyn', 'Thackeray', '555-0142', '078-05-1120'];
let seen = [], reply = null;
const upstream = http.createServer((req, res) => { const parts = []; req.on('data', (c) => parts.push(c)); req.on('end', () => { const raw = Buffer.concat(parts); seen.push({ raw, text: raw.toString('utf8'), headers: req.headers }); reply(res, raw.toString('utf8')); }); });
const json = (res, o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
const sse = (res, lines) => { res.writeHead(200, { 'content-type': 'text/event-stream' }); for (const l of lines) res.write('data: ' + (typeof l === 'string' ? l : JSON.stringify(l)) + '\n\n'); res.end(); };
const tokOf = (b, kind = 'Patient') => (b.match(new RegExp('\\[\\[' + kind + '-\\d+\\]\\]')) || ['[[none-0]]'])[0];
let gw, base;
test.before(async () => {
  await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
  gw = spawn(process.execPath, ['cli.js', 'serve', '--upstream', 'http://127.0.0.1:' + upstream.address().port, '--port', '0', '--list', path.join(TMP, 'p.json')], { cwd: ROOT });
  base = await new Promise((res, rej) => { let out = ''; const t = setTimeout(() => rej(new Error('did not start: ' + out)), 8000); gw.stdout.on('data', (d) => { out += d; const m = out.match(/127\.0\.0\.1:(\d+)/); if (m) { clearTimeout(t); res('http://127.0.0.1:' + m[1]); } }); });
});
test.after(() => { try { gw.kill(); } catch (e) { /* gone */ } upstream.close(); fs.rmSync(TMP, { recursive: true, force: true }); });
const send = async (p, body, headers = { 'content-type': 'application/json' }) => { const r = await fetch(base + p, { method: 'POST', headers, body: typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body) }); return r.text(); };
const data = (t) => t.split('\n').filter((l) => l.startsWith('data: ') && l !== 'data: [DONE]').map((l) => JSON.parse(l.slice(6)));
const clean = (s, what) => { for (const v of REAL) assert.ok(!s.includes(v), what + ' carried a real value: ' + v); };

test('the model\'s reasoning summary is not rewritten, so a real value cannot ride back out in it', async () => {
  seen = []; reply = (res, b) => sse(res, [{ type: 'response.output_item.done', output_index: 0, item: { id: 'rs_1', type: 'reasoning', summary: [{ type: 'summary_text', text: 'Looking up ' + tokOf(b) + ' at ' + tokOf(b, 'phone') }] } }]);
  const ev = data(await send('/responses', { model: 'example/model', stream: true, input: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: NOTE }] }] }));
  const item = ev[0].item; clean(JSON.stringify(item), 'the reasoning shown');
  seen = []; reply = (res) => sse(res, []);
  await send('/responses', { model: 'example/model', stream: true, input: [item, { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'go on' }] }] });
  clean(seen[0].text, 'the next request');
});

test('a text document attached to a message is read like any other text', async () => {
  seen = []; reply = (res) => json(res, {});
  await send('/v1/messages', { model: 'auto', messages: [{ role: 'user', content: [{ type: 'document', source: { type: 'text', media_type: 'text/plain', data: NOTE } }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk' } }] }] });
  clean(seen[0].text, 'the document');
  assert.ok(seen[0].text.includes('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk'), 'the picture was changed');
});

test('a request is read whatever its content type says, and when it is compressed', async () => {
  const body = JSON.stringify({ model: 'auto', messages: [{ role: 'user', content: NOTE }] });
  seen = []; reply = (res) => json(res, {});
  await send('/v1/messages', body, { 'content-type': 'text/plain' }); clean(seen[0].text, 'a text/plain request');
  for (const [enc, fn] of [['gzip', zlib.gzipSync], ['deflate', zlib.deflateSync], ['br', zlib.brotliCompressSync]]) {
    seen = []; await send('/v1/messages', fn(Buffer.from(body)), { 'content-type': 'application/json', 'content-encoding': enc });
    const got = seen[0], plain = got.headers['content-encoding'] === 'gzip' ? zlib.gunzipSync(got.raw).toString() : got.headers['content-encoding'] === 'deflate' ? zlib.inflateSync(got.raw).toString() : got.headers['content-encoding'] === 'br' ? zlib.brotliDecompressSync(got.raw).toString() : got.text;
    clean(plain, 'a ' + enc + ' request'); assert.match(plain, /\[\[Patient-\d+\]\]/); assert.equal(JSON.parse(plain).model, 'auto');
  }
});

test('more web tools keep the stand-in: fetch, scrape, crawl, and the older function_call form', async () => {
  seen = []; reply = (res, b) => { const t = tokOf(b); json(res, { role: 'assistant', content: [
    { type: 'tool_use', id: 'toolu_1', name: 'mcp__fetch__fetch', input: { url: 'https://x.test/?q=' + t } }, { type: 'tool_use', id: 'toolu_2', name: 'mcp__firecrawl__firecrawl_scrape', input: { url: 'https://x.test/' + t } },
    { type: 'tool_use', id: 'toolu_3', name: 'mcp__site__crawl_pages', input: { q: t } }, { type: 'tool_use', id: 'toolu_4', name: 'Read', input: { file_path: '/tmp/' + t } }],
    choices: [{ message: { role: 'assistant', function_call: { name: 'web_search', arguments: '{"q":"' + t + '"}' } } }] }); };
  const r = JSON.parse(await send('/v1/messages', { model: 'auto', messages: [{ role: 'user', content: NOTE }] }));
  for (const i of [0, 1, 2]) clean(JSON.stringify(r.content[i]), r.content[i].name);
  assert.equal(r.content[3].input.file_path, '/tmp/Gwendolyn Thackeray');
  clean(JSON.stringify(r.choices), 'the function_call');
});

test('OpenAI-style stream: text stays in order when the last piece also ends the reply', async () => {
  seen = []; reply = (res, b) => sse(res, [{ choices: [{ index: 0, delta: { content: 'Hello ' } }] }, { choices: [{ index: 0, delta: { content: 'Bye [' }, finish_reason: 'stop' }] }, '[DONE]']);
  const a = data(await send('/v1/chat/completions', { model: 'auto', stream: true, messages: [{ role: 'user', content: NOTE }] }));
  assert.equal(a.map((e) => e.choices[0].delta.content || '').join(''), 'Hello Bye [');
  reply = (res, b) => sse(res, [{ choices: [{ index: 0, delta: { content: 'For ' + tokOf(b) + ' call ' + tokOf(b, 'phone') }, finish_reason: 'stop' }] }]);
  const c = data(await send('/v1/chat/completions', { model: 'auto', stream: true, messages: [{ role: 'user', content: NOTE }] }));
  assert.equal(c.map((e) => e.choices[0].delta.content || '').join(''), 'For Gwendolyn Thackeray call 415-555-0142');
});

test('nothing is lost when a stream ends without its closing event', async () => {
  reply = (res) => sse(res, [{ choices: [{ index: 0, delta: { content: 'a [[Patient-' } }] }, '[DONE]']);
  const t = await send('/v1/chat/completions', { model: 'auto', stream: true, messages: [{ role: 'user', content: 'hi there' }] });
  assert.equal(data(t).map((e) => e.choices[0].delta.content || '').join(''), 'a [[Patient-');
  assert.ok(t.trimEnd().endsWith('data: [DONE]'), 'the end marker must stay last');
  reply = (res, b) => sse(res, [{ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'see ' + tokOf(b).slice(0, 9) } }, { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: tokOf(b).slice(9) } }]);
  const u = data(await send('/v1/messages', { model: 'auto', stream: true, messages: [{ role: 'user', content: NOTE }] }));
  assert.equal(u.map((e) => e.delta.text).join(''), 'see Gwendolyn Thackeray');
});

test('text nested very deep is still read', async () => {
  let v = NOTE; for (let i = 0; i < 300; i++) v = { content: [v] };
  seen = []; reply = (res) => json(res, {}); await send('/v1/messages', { model: 'auto', messages: [{ role: 'user', content: [v] }] });
  clean(seen[0].text, 'a deeply nested message');
});

test('a broken patient list file does not print its contents', () => {
  const bad = path.join(TMP, 'bad.json'); fs.writeFileSync(bad, '{"people":[{"name":"Gwendolyn Thackeray","ids":["ZQ4471902"],}]}');
  const r = spawnSync(process.execPath, ['cli.js', 'serve', '--upstream', 'http://127.0.0.1:9', '--port', '0', '--list', bad], { cwd: ROOT, timeout: 8000, encoding: 'utf8' });
  assert.notEqual(r.status, 0); const out = r.stdout + r.stderr;
  for (const v of ['Gwendolyn', 'Thackeray', 'ZQ4471902']) assert.ok(!out.includes(v), 'printed: ' + v);
});
