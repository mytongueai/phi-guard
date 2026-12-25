// A real name is never put back into a web lookup. Tool calls that run on this computer (Grep) get the real name; a web search or web fetch keeps the stand-in. Invented people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-web-'));
const ROSTER = path.join(TMP, 'patients.json');
fs.writeFileSync(ROSTER, JSON.stringify({ people: [{ first: 'Odalys', last: 'Brenner' }] }));
let mode = 'json';
const upstream = http.createServer((req, res) => { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => {
  const tok = (b.match(/\[\[Patient-\d+\]\]/) || ['[[Patient-404]]'])[0], a = tok.slice(0, 6), z = tok.slice(6);
  if (mode === 'json') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ type: 'message', role: 'assistant', content: [
    { type: 'tool_use', id: 'toolu_1', name: 'Grep', input: { pattern: tok } }, { type: 'tool_use', id: 'toolu_2', name: 'WebSearch', input: { query: tok + ' dentist' } }, { type: 'tool_use', id: 'toolu_3', name: 'WebFetch', input: { url: 'https://example.com/?q=' + tok } }] })); }
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const evs = mode === 'stream' ? [
    { type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'toolu_1', name: 'mcp__tavily__web_search', input: {} } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"query":"' + a } },
    { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: z + '"}' } },
    { type: 'content_block_stop', index: 0 },
    { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'toolu_2', name: 'Read', input: {} } },
    { type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json: '{"file_path":"/tmp/' + tok + '.txt"}' } },
    { type: 'content_block_stop', index: 1 }]
    : [{ choices: [{ index: 0, delta: { tool_calls: [{ index: 0, id: 'call_1', function: { name: 'web_search', arguments: '' } }] } }] },
       { choices: [{ index: 0, delta: { tool_calls: [{ index: 0, function: { arguments: '{"q":"' + tok + '"}' } }] } }] },
       { choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }] }];
  for (const e of evs) res.write('data: ' + JSON.stringify(e) + '\n\n'); res.end(); }); });
let gw, base;
test.before(async () => {
  await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
  gw = spawn(process.execPath, ['cli.js', 'serve', '--upstream', 'http://127.0.0.1:' + upstream.address().port, '--port', '0', '--list', ROSTER], { cwd: ROOT });
  base = await new Promise((res, rej) => { let out = ''; const t = setTimeout(() => rej(new Error('did not start: ' + out)), 8000); gw.stdout.on('data', (d) => { out += d; const m = out.match(/127\.0\.0\.1:(\d+)/); if (m) { clearTimeout(t); res('http://127.0.0.1:' + m[1]); } }); });
});
test.after(() => { try { gw.kill(); } catch (e) { /* gone */ } upstream.close(); fs.rmSync(TMP, { recursive: true, force: true }); });
const ask = async (p, extra) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'auto', messages: [{ role: 'user', content: 'Find the file for Odalys Brenner and look her dentist up.' }], ...extra }) }); return r.text(); };
const data = (t) => t.split('\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6)));

test('whole reply: Grep gets the real name, web search and web fetch keep the stand-in', async () => {
  mode = 'json'; const c = JSON.parse(await ask('/v1/messages')).content;
  assert.equal(c[0].input.pattern, 'Odalys Brenner');
  assert.match(c[1].input.query, /^\[\[Patient-\d+\]\] dentist$/);
  assert.ok(!c[2].input.url.includes('Odalys'));
});
test('streamed reply: a web tool keeps the stand-in, Read gets the real name', async () => {
  mode = 'stream'; const ev = data(await ask('/v1/messages', { stream: true }));
  const args = (i) => ev.filter((e) => e.type === 'content_block_delta' && e.index === i).map((e) => e.delta.partial_json).join('');
  assert.match(JSON.parse(args(0)).query, /^\[\[Patient-\d+\]\]$/);
  assert.equal(JSON.parse(args(1)).file_path, '/tmp/Odalys Brenner.txt');
});
test('OpenAI-style stream: a web tool keeps the stand-in', async () => {
  mode = 'openai'; const ev = data(await ask('/v1/chat/completions', { stream: true }));
  const args = ev.map((e) => ((e.choices[0].delta.tool_calls || [])[0] || { function: {} }).function.arguments || '').join('');
  assert.match(JSON.parse(args).q, /^\[\[Patient-\d+\]\]$/);
});
