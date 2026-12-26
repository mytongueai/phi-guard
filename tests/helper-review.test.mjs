// What a separate review of the helper found. Through the real functions and the real go-between, with a toy model. Invented people.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createRequire } from 'node:module';
const need = createRequire(import.meta.url), { createMasker } = need('../mask.js'), { openHelper, strangers } = need('../helper.js'), { createChatGateway } = need('../proxy.js');
const roster = (today) => ({ people: [{ first: 'Theo', last: 'Vantrell', today }] });
// The toy calls these words names, and counts how often it is asked to read.
const NAMES = 'zelda brisby morgan juan pedro cruz souza samira omar haddad'.split(' ');
async function toy(slow) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'toy-')), vocab = { '[PAD]': 0, '[UNK]': 1, '[CLS]': 2, '[SEP]': 3 }; let id = 4; for (const n of NAMES) vocab[n] = id++; const last = id;
  for (const c of 'abcdefghijklmnopqrstuvwxyz0123456789') { vocab[c] = id++; vocab['##' + c] = id++; }
  fs.writeFileSync(path.join(dir, 'tokenizer.json'), JSON.stringify({ model: { vocab } })); fs.writeFileSync(path.join(dir, 'id2label.json'), JSON.stringify({ 0: 'O', 1: 'B-first_name', 2: 'B-date_of_birth' }));
  const asked = { reads: 0 };
  const ort = { Tensor: class { constructor(t, d) { this.data = d; } }, InferenceSession: { create: async () => ({ inputNames: ['input_ids', 'attention_mask'], outputNames: ['logits'], run: async (f) => { asked.reads++; if (slow) await new Promise((r) => setTimeout(r, slow)); return { logits: { data: Float32Array.from([...f.input_ids.data].flatMap((x) => (x > 3n && x < BigInt(last) ? [0, 9, 0] : [9, 0, 0]))) } }; } }) } };
  return { asked, helper: await openHelper(dir, ort) };
}
test('a listed name with a date or number stuck to it is still hidden', () => {
  for (const today of [true, false]) for (const t of ['open Vantrell20240315_pano.jpg', 'xray file Vantrell04141972.dcm', 'call Vantrell55501 now', 'VANTRELL20240315']) { const m = createMasker(roster(today)), out = m.mask(t, {}); assert.doesNotMatch(out, /vantrell/i, out); assert.equal(m.restore(out), t); }
  const m = createMasker({ people: [{ first: 'Miguel', last: 'Luu', today: true }] }); assert.doesNotMatch(m.mask('LUU588019498 and LUU20240315', {}), /LUU|588019498/);
});
test('checksums and pictures do not keep the helper busy', async () => {
  const hash = (i) => need('node:crypto').createHash('sha256').update('x' + i).digest('hex'), a = await toy();
  await a.helper.find(Array.from({ length: 60 }, (_, i) => hash(i) + '  file').join('\n')); assert.ok(a.asked.reads <= 4, a.asked.reads + ' readings for 60 checksums');
  const b = await toy(); await b.helper.find('Zelda ' + 'data:image/png;base64,' + need('node:crypto').randomBytes(15000).toString('base64') + ' called'); assert.ok(b.asked.reads <= 2, b.asked.reads + ' readings for one picture');
});
test('two people who share a name are two people', () => {
  const run = (t) => { const w = (x) => ({ from: x.index, to: x.index + x[0].length, kind: 'name' }), m = createMasker(roster()); m.expect(new Map([[t, [...t.matchAll(/(?:Zelda|Omar|Samira)(?: \p{Lu}\p{L}+)?/gu)].map(w)]])); const out = m.mask(t, {}); assert.equal(m.restore(out), t); return out.match(/Person-\d+/g); };
  let p = run('Zelda Brisby called. Zelda Morgan also called.'); assert.notEqual(p[0], p[1]);
  p = run('Samira Haddad referred Omar Haddad.'); assert.notEqual(p[0], p[1]);
  p = run('Zelda Brisby called. Zelda wants Friday.'); assert.equal(p[0], p[1], 'the same person is still the same person');
});
test('a name with small words in it is hidden whole', async () => {
  const { helper } = await toy(), t = 'Juan de la Cruz called. Pedro de Souza called.'; const got = (await helper.find(t)).filter((x) => x.kind === 'name').map((x) => t.slice(x.from, x.to)); assert.deepEqual(got, ['Juan de la Cruz', 'Pedro de Souza']);
});
test('what the helper finds never changes the AI tool\'s own instructions, dates and phones included', () => {
  const m = createMasker(roster()), t = 'seen 1961-04-02, 3125550144, QX4471902'; m.expect(new Map([[t, [['1961-04-02', 'date'], ['3125550144', 'phone'], ['QX4471902', 'id']].map(([v, kind]) => ({ from: t.indexOf(v), to: t.indexOf(v) + v.length, kind }))]]));
  assert.doesNotMatch(m.mask(t, {}), /1961|0144|QX447/); const own = 'Started 1961-04-02. Main line 3125550144. Build QX4471902.'; assert.equal(m.mask(own, {}, { tool: true }), own); assert.doesNotMatch(m.mask('again 1961-04-02 or 3125550144 or QX4471902', {}), /1961|0144|QX447/);
});
test('well known programs, time stamps and build numbers are not patients', async () => {
  const sure = (t) => strangers(t, [...t.matchAll(/[\p{L}\p{N}]+/gu)].map((x) => ({ from: x.index, to: x.index + x[0].length, ids: [1], score: Float64Array.from([0.95, 0, 0, 0, 0, 0]) }))).map((x) => t.slice(x.from, x.to));
  for (const t of ['Grafana, Kafka, Redis', 'Claude', 'Henry Schein', 'Jane Street']) assert.deepEqual(sure(t), [], t);
  const calm = (t) => strangers(t, [...t.matchAll(/[\p{L}\p{N}]+/gu)].map((x) => ({ from: x.index, to: x.index + x[0].length, ids: [1], score: new Float64Array(6) }))).map((x) => t.slice(x.from, x.to));
  for (const t of ['2020-01-01T00:00:00Z', 'released 2019-04-02', 'build ID 4815162342', 'feature/AB123456']) assert.deepEqual(calm(t), [], t);
});
test('a listed last name that is a common computer or office word stays readable without a schedule', () => {
  for (const w of 'Close Main State Server Payment Null Settle Means Balance Billing Review Kind Label Index Source Guard Mock Crowns Molar Sealant'.split(' ')) { const m = createMasker({ people: [{ first: 'Theo', last: w }] }), t = `the ${w.toLowerCase()} and ${w} here`; assert.equal(m.mask(t, {}), t); }
});
async function between(helper) {
  const ai = http.createServer((q, r) => { q.resume(); q.on('end', () => { r.setHeader('content-type', 'application/json'); r.end('{"content":[]}'); }); }); await new Promise((r) => ai.listen(0, '127.0.0.1', r));
  const made = createChatGateway({ upstream: 'http://127.0.0.1:' + ai.address().port, roster: roster(), helper }), server = made.server || made; await new Promise((r) => server.listen(0, '127.0.0.1', r)); const url = 'http://127.0.0.1:' + server.address().port + '/v1/messages';
  return { say: (texts, signal) => fetch(url, { method: 'POST', signal, body: JSON.stringify({ messages: texts.map((content) => ({ role: 'user', content })) }) }).then((r) => r.text()), stop: () => { server.close(); server.closeAllConnections(); ai.close(); ai.closeAllConnections(); } };
}
test('going back and forth between two chats does not read either one again', async () => {
  const { asked, helper } = await toy(), g = await between(helper);
  try { await g.say(['Zelda called', 'Omar too']); await g.say(['title please']); const n = asked.reads; await g.say(['Zelda called', 'Omar too']); assert.equal(asked.reads, n); } finally { g.stop(); }
});
test('when the chat gives up, the helper stops reading', async () => {
  const { asked, helper } = await toy(20), g = await between(helper), quit = new AbortController();
  try { const p = g.say([Array.from({ length: 30000 }, () => 'qq').join(' ')], quit.signal).catch(() => 0); await new Promise((r) => setTimeout(r, 200)); quit.abort(); await p; await new Promise((r) => setTimeout(r, 150)); const n = asked.reads; await new Promise((r) => setTimeout(r, 300)); assert.ok(n > 0); assert.equal(asked.reads, n); } finally { g.stop(); }
});
