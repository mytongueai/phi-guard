// The request and reply format Codex uses (the Responses format), through the real command. Invented people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-codex-'));
fs.writeFileSync(path.join(TMP, 'p.json'), JSON.stringify({ people: [{ first: 'Mateo', last: 'Ibarra-Quintero' }] }));
let seen = '';
const upstream = http.createServer((req, res) => { let b = ''; req.on('data', (c) => { b += c; }); req.on('end', () => { seen = b;
  const tok = (b.match(/\[\[Patient-\d+\]\]/) || ['[[Patient-404]]'])[0], a = tok.slice(0, 4), z = tok.slice(4);
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const evs = [
    { type: 'response.output_item.added', output_index: 0, item: { id: 'msg_1', type: 'message', role: 'assistant', content: [] } },
    { type: 'response.output_text.delta', item_id: 'msg_1', output_index: 0, content_index: 0, delta: 'Chart for ' + a },
    { type: 'response.output_text.delta', item_id: 'msg_1', output_index: 0, content_index: 0, delta: z + ' is open. [' },
    { type: 'response.output_text.done', item_id: 'msg_1', output_index: 0, content_index: 0, text: 'Chart for ' + tok + ' is open. [' },
    { type: 'response.output_item.added', output_index: 1, item: { id: 'fc_1', type: 'function_call', name: 'shell', call_id: 'call_1', arguments: '' } },
    { type: 'response.function_call_arguments.delta', item_id: 'fc_1', output_index: 1, delta: '{"command":"grep -r \\"' + tok + '\\" notes/"}' },
    { type: 'response.function_call_arguments.done', item_id: 'fc_1', output_index: 1, arguments: '{"command":"grep -r \\"' + tok + '\\" notes/"}' },
    { type: 'response.output_item.added', output_index: 2, item: { id: 'fc_2', type: 'function_call', name: 'web_search', call_id: 'call_2', arguments: '' } },
    { type: 'response.function_call_arguments.delta', item_id: 'fc_2', output_index: 2, delta: '{"query":"' + tok + '"}' },
    { type: 'response.function_call_arguments.done', item_id: 'fc_2', output_index: 2, arguments: '{"query":"' + tok + '"}' },
    { type: 'response.completed', response: { id: 'resp_1', output: [{ id: 'msg_1', type: 'message', content: [{ type: 'output_text', text: 'Chart for ' + tok + ' is open. [' }] }, { id: 'fc_2', type: 'function_call', name: 'web_search', arguments: '{"query":"' + tok + '"}' }] } }];
  for (const e of evs) res.write('event: ' + e.type + '\ndata: ' + JSON.stringify(e) + '\n\n'); res.end(); }); });
let gw, base;
test.before(async () => {
  await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
  gw = spawn(process.execPath, ['cli.js', 'serve', '--upstream', 'http://127.0.0.1:' + upstream.address().port + '/inference/v1', '--port', '0', '--list', path.join(TMP, 'p.json')], { cwd: ROOT });
  base = await new Promise((res, rej) => { let out = ''; const t = setTimeout(() => rej(new Error('did not start: ' + out)), 8000); gw.stdout.on('data', (d) => { out += d; const m = out.match(/127\.0\.0\.1:(\d+)/); if (m) { clearTimeout(t); res('http://127.0.0.1:' + m[1]); } }); });
});
test.after(() => { try { gw.kill(); } catch (e) { /* gone */ } upstream.close(); fs.rmSync(TMP, { recursive: true, force: true }); });

test('a Codex-style request leaves with stand-ins and the streamed reply comes back real', async () => {
  const r = await fetch(base + '/responses', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model: 'example/model', stream: true, instructions: 'You are a coding agent.',
    input: [{ type: 'message', role: 'user', content: [{ type: 'input_text', text: 'Open the chart for Mateo Ibarra-Quintero, teléfono 305-555-0177.' }] },
      { type: 'function_call', name: 'shell', call_id: 'call_0', arguments: '{"command":"cat notes/Mateo Ibarra-Quintero.txt"}' },
      { type: 'function_call_output', call_id: 'call_0', output: 'DOB 12/03/1988. Phone 305-555-0177.' }] }) });
  const text = await r.text(); assert.equal(r.status, 200);
  for (const v of ['Mateo', 'Ibarra', '555-0177', '12/03/1988']) assert.ok(!seen.includes(v), 'left this computer: ' + v);
  const ev = text.split('\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6)));
  const deltas = (id) => ev.filter((e) => e.type.endsWith('.delta') && e.item_id === id).map((e) => e.delta).join('');
  assert.equal(deltas('msg_1'), 'Chart for Mateo Ibarra-Quintero is open. [');
  assert.equal(ev.find((e) => e.type === 'response.output_text.done').text, 'Chart for Mateo Ibarra-Quintero is open. [');
  assert.equal(JSON.parse(deltas('fc_1')).command, 'grep -r "Mateo Ibarra-Quintero" notes/');
  assert.match(JSON.parse(deltas('fc_2')).query, /^\[\[Patient-\d+\]\]$/, 'a web search got the real name');
  assert.match(JSON.parse(ev.find((e) => e.type === 'response.function_call_arguments.done' && e.item_id === 'fc_2').arguments).query, /^\[\[Patient-\d+\]\]$/);
  const done = ev.find((e) => e.type === 'response.completed').response.output;
  assert.equal(done[0].content[0].text, 'Chart for Mateo Ibarra-Quintero is open. [');
  assert.match(JSON.parse(done[1].arguments).query, /^\[\[Patient-\d+\]\]$/);
});
