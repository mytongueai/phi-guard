// What the second look at the helper found. Invented people.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createRequire } from 'node:module';
const need = createRequire(import.meta.url), { createMasker } = need('../mask.js'), { strangers } = need('../helper.js'), { createChatGateway } = need('../proxy.js');
const list = { people: [{ first: 'Theo', last: 'Vantrell' }] };
function numbers(t, names) { const m = createMasker(list); m.expect(new Map([[t, names.map((n) => ({ from: t.indexOf(n), to: t.indexOf(n) + n.length, kind: 'name' }))]])); const out = m.mask(t, {}); assert.equal(m.restore(out), t); return out.match(/Person-\d+/g); }
const see = (t, p) => strangers(t, [...t.matchAll(/[\p{L}\p{N}]+/gu)].map((x) => ({ from: x.index, to: x.index + x[0].length, ids: [1], score: Float64Array.from([typeof p === 'function' ? p(x[0]) : p, 0, 0, 0, 0, 0]) }))).map((x) => t.slice(x.from, x.to));
test('a first name that looks like a small word still tells two people apart', () => {
  for (const [a, b] of [['Van Morrison', 'Jim Morrison'], ['Al Smith', 'Jane Smith'], ['Di Chen', 'Wei Chen'], ['Ann Lee', 'Lee Ann Morris']]) { const p = numbers(`${a} is at 2. ${b} is at 3.`, [a, b]); assert.notEqual(p[0], p[1], a + ' and ' + b); }
  for (const [a, b] of [['Maria Quintero', 'Quintero, Maria'], ['Zelda Brisby', 'Zelda Marie Brisby'], ['Juan de la Cruz', 'Juan Cruz']]) { const p = numbers(`${a} is at 2. ${b} is at 3.`, [a, b]); assert.equal(p[0], p[1], a + ' and ' + b); }
});
test('what a person does is not part of the name', () => { assert.deepEqual(see('Maria called. The lab called too.', (w) => (/Maria|called/.test(w) ? 0.95 : 0)), ['Maria']); });
test('Ruby, Jenkins and Mac are people too', () => { assert.deepEqual(see('Ruby Okafor and Mac Jenkins', (w) => (w === 'and' ? 0 : 0.95)), ['Ruby Okafor', 'Mac Jenkins']); });
test('a big log full of numbers is gone through quickly', () => { const t = Array.from({ length: 9000 }, (_, i) => `row ${100000 + i} 2001-02-03 AB${10000 + i}`).join('\n'), at = process.cpuUsage().user; see(t, 0); assert.ok(process.cpuUsage(undefined).user - at < 1.5e6, Math.round((process.cpuUsage().user - at) / 1000) + ' ms'); });
test('one text the helper cannot read does not switch it off for the others', async () => {
  let sent = ''; const ai = http.createServer((q, r) => { sent = ''; q.on('data', (d) => (sent += d)); q.on('end', () => { r.setHeader('content-type', 'application/json'); r.end('{"content":[]}'); }); }); await new Promise((r) => ai.listen(0, '127.0.0.1', r));
  const helper = { find: async (t) => { if (t.includes('boom')) throw new Error('x'); return [...t.matchAll(/Zelda/g)].map((x) => ({ from: x.index, to: x.index + 5, kind: 'name' })); } }, said = [], g = createChatGateway({ upstream: 'http://127.0.0.1:' + ai.address().port, roster: list, helper, say: (x) => said.push(x) }); await new Promise((r) => g.server.listen(0, '127.0.0.1', r));
  try { await (await fetch('http://127.0.0.1:' + g.server.address().port + '/v1/messages', { method: 'POST', body: JSON.stringify({ messages: ['boom', 'Zelda called'].map((content) => ({ role: 'user', content })) }) })).text(); assert.doesNotMatch(sent, /Zelda/); assert.equal(said.length, 1); } finally { g.close(); g.server.closeAllConnections(); ai.close(); ai.closeAllConnections(); }
});
