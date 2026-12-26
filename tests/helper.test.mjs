// The local helper: names nobody put on the list. Through the real command, with a toy model in place of the real one. Invented people.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { service, ROOT } from './helpers.mjs';
const need = createRequire(import.meta.url);
let s; test.before(async () => { s = await service(); }); test.after(() => s.stop());
// A helper folder like the real one: word list, labels, a "model" and a "runtime" that calls the words zelda and brisby first names.
function toy(name, runtime) {
  const dir = path.join(s.tmp, name), lib = path.join(dir, 'node_modules', 'onnxruntime-node'); fs.mkdirSync(lib, { recursive: true });
  fs.writeFileSync(path.join(dir, 'tokenizer.json'), JSON.stringify({ model: { vocab: { '[PAD]': 0, '[UNK]': 1, '[CLS]': 2, '[SEP]': 3, zelda: 4, brisby: 5 } } }));
  fs.writeFileSync(path.join(dir, 'id2label.json'), JSON.stringify({ 0: 'O', 1: 'B-first_name' })); fs.writeFileSync(path.join(dir, 'model_int8.onnx'), 'toy');
  fs.writeFileSync(path.join(lib, 'package.json'), '{"name":"onnxruntime-node","version":"0.0.0","main":"i.js"}');
  fs.writeFileSync(path.join(lib, 'i.js'), runtime || `exports.Tensor = class { constructor(t, d) { this.data = d; } };
exports.InferenceSession = { create: async () => ({ inputNames: ['input_ids', 'attention_mask'], outputNames: ['logits'], run: async (f) => ({ logits: { data: Float32Array.from([...f.input_ids.data].flatMap((x) => (x > 3n ? [0, 9] : [9, 0]))) } }) }) };`);
  return dir;
}
async function guard(args) {
  const g = spawn(process.execPath, ['cli.js', 'serve', '--upstream', s.address, '--port', '0', ...args], { cwd: ROOT, env: { ...process.env, HOME: s.tmp } }), said = { text: '' };
  const url = await new Promise((ok, no) => { const see = (d) => { said.text += d; const m = said.text.match(/127\.0\.0\.1:(\d+)/); if (m) ok('http://127.0.0.1:' + m[1]); }; g.stdout.on('data', see); g.stderr.on('data', see); g.on('exit', () => no(new Error('stopped: ' + said.text))); });
  let got; const turn = async (messages, reply) => { s.answer((b) => { got = JSON.parse(b); return [{ type: 'text', text: reply || 'ok' }]; }); const r = await (await fetch(url + '/v1/messages', { method: 'POST', body: JSON.stringify({ system: 'You are zelda', messages }) })).json(); return { sent: got, shown: r.content[0].text }; };
  return { said, turn, stop: () => { g.kill(); s.answer(null); } };
}
const user = (content) => ({ role: 'user', content });
test('a caller nobody listed leaves as a Person, a listed patient as a Patient, and both come back real', async () => {
  const g = await guard(['--list', s.file('h1.csv', 'LName,FName\nVantrell,Theo\n'), '--helper', toy('toy1')]);
  try {
    const t = 'Zelda Brisby called for her son Theo Vantrell. Zelda wants Friday.', a = await g.turn([user(t)], 'Tell [[Person-1]] and [[Patient-1]] yes.'), sent = a.sent.messages[0].content;
    assert.doesNotMatch(sent, /Zelda|Brisby|Theo|Vantrell/); assert.match(sent, /^\[\[Person-1\]\] called for her son \[\[Patient-1\]\]\. \[\[Person-1\.\d\]\] wants Friday\.$/); assert.equal(a.shown, 'Tell Zelda Brisby and Theo Vantrell yes.');
    const b = await g.turn([user(t), { role: 'assistant', content: 'Tell Zelda Brisby yes.' }, user([{ type: 'tool_result', tool_use_id: 'x', content: 'note: ZELDA paid' }])]);
    assert.doesNotMatch(JSON.stringify(b.sent.messages), /zelda|brisby/i); assert.equal(b.sent.system, 'You are zelda', 'the tool\'s own instructions are not patient text');
  } finally { g.stop(); }
});
test('a helper that breaks never stops the chat and never uncovers the list, and the guard says so', async () => {
  const g = await guard(['--list', s.file('h2.csv', 'LName,FName\nVantrell,Theo\n'), '--helper', toy('toy2', `exports.Tensor = class {}; exports.InferenceSession = { create: async () => ({ inputNames: ['input_ids'], outputNames: ['logits'], run: async () => { throw new Error('zelda'); } }) };`)]);
  try { const a = await g.turn([user('Theo Vantrell and Zelda called')]); assert.match(a.sent.messages[0].content, /^\[\[Patient-1\]\] and Zelda called$/); assert.match(g.said.text, /helper/i); assert.doesNotMatch(g.said.text, /zelda/i); } finally { g.stop(); }
});
test('check uses the helper too, and --no-helper leaves it out', () => {
  const dir = toy('toy3'), run = (...a) => spawnSync(process.execPath, ['cli.js', 'check', '-', ...a], { cwd: ROOT, input: 'Zelda called', encoding: 'utf8', timeout: 20000, env: { ...process.env, HOME: s.tmp } });
  const a = run('--helper', dir); assert.equal(a.status, 0, a.stderr); assert.match(a.stdout, /\[\[Person-1\]\] called/); assert.match(a.stderr, /1 other person/); assert.match(run('--helper', dir, '--no-helper').stdout, /Zelda called/);
});
test('a downloaded helper file that is not the expected one is thrown away', async () => {
  const web = http.createServer((q, r) => r.end('not the model')); await new Promise((r) => web.listen(0, '127.0.0.1', r));
  const { fetchFile } = need('../helper.js'), to = path.join(s.tmp, 'got.bin'), at = 'http://127.0.0.1:' + web.address().port + '/m';
  try { await assert.rejects(fetchFile(at, to, 'a'.repeat(64)), /not the file/); assert.ok(!fs.existsSync(to)); await fetchFile(at, to, need('node:crypto').createHash('sha256').update('not the model').digest('hex')); assert.equal(fs.readFileSync(to, 'utf8'), 'not the model'); } finally { web.close(); }
});
