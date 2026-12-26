// A request the guard cannot read must stop here. Real connections, a stand-in AI service, invented people.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
const { createChatGateway } = createRequire(import.meta.url)('../proxy.js');
const NAME = 'Zelda Brisby', GOOD = JSON.stringify({ messages: [{ role: 'user', content: NAME + ' needs a crown' }] });

async function setup(answer) {
  const got = [];
  const ai = http.createServer((q, s) => { const b = []; q.on('data', (c) => b.push(c)); q.on('end', () => { got.push(Buffer.concat(b)); if (answer) return answer(q, s); s.writeHead(200, { 'content-type': 'application/json' }); s.end('{"ok":true}'); }); });
  await new Promise((r) => ai.listen(0, '127.0.0.1', r));
  const g = createChatGateway({ upstream: 'http://127.0.0.1:' + ai.address().port, roster: { people: [{ first: 'Zelda', last: 'Brisby' }] } });
  await new Promise((r) => g.listen(0, r));
  const send = (body, headers = {}, path = '/v1/messages', method = 'POST') => new Promise((ok, no) => { const q = http.request({ host: '127.0.0.1', port: g.server.address().port, path, method, headers: { 'content-type': 'application/json', ...headers } }, (s) => { let t = ''; s.on('data', (c) => { t += c; }); s.on('end', () => ok({ status: s.statusCode, headers: s.headers, text: t })); }); q.on('error', no); q.end(body); });
  return { got, g, send, stop: () => { g.close(); ai.close(); ai.closeAllConnections?.(); g.server.closeAllConnections?.(); } };
}
const deep = '{"messages":[{"role":"user","content":' + '['.repeat(4500) + JSON.stringify(NAME) + ']'.repeat(4500) + '}]}';
const BAD = {
  'cut off halfway': [GOOD.slice(0, -4)],
  'plain text': [NAME + ' needs a crown', { 'content-type': 'text/plain' }],
  'a form': ['note=' + NAME, { 'content-type': 'application/x-www-form-urlencoded' }],
  'a bare string': [JSON.stringify(NAME)],
  'broken letters': [Buffer.concat([Buffer.from('{"messages":[{"role":"user","content":"' + NAME + ' '), Buffer.from([0xff, 0xfe]), Buffer.from('"}]}')])],
  'broken packing': [Buffer.from(NAME), { 'content-encoding': 'gzip' }],
  'unknown packing': [Buffer.from(GOOD), { 'content-encoding': 'snappy' }],
  'nested too deep': [deep],
};
for (const [what, [body, headers]] of Object.entries(BAD))
  test('not sent on: ' + what, async () => {
    const s = await setup();
    try {
      const r = await s.send(body, headers);
      assert.equal(s.got.length, 0, 'it reached the AI service');
      assert.equal(r.status, 400);
      assert.match(JSON.parse(r.text).error.message, /PHI Guard/);
      assert.ok(!r.text.includes('Zelda') && !r.text.includes('Brisby'));
      assert.equal(s.g.stats.unread, 1);
      const ok = await s.send(GOOD); // the chat goes on
      assert.equal(ok.status, 200);
      assert.match(String(s.got[0]), /\[\[Patient-1\]\] needs a crown/);
    } finally { s.stop(); }
  });
test('not sent on: the guard itself breaks', async () => {
  const s = await setup();
  try {
    const was = s.g.masker.begin;
    s.g.masker.begin = () => { throw new Error(NAME); };
    const r = await s.send(GOOD);
    assert.equal(s.got.length, 0);
    assert.equal(r.status, 400);
    assert.ok(!r.text.includes('Zelda'));
    s.g.masker.begin = was;
    assert.equal((await s.send(GOOD)).status, 200);
  } finally { s.stop(); }
});
test('a request with nothing in it still goes through, and so does a packed one the guard can open', async () => {
  const s = await setup();
  try {
    assert.equal((await s.send(undefined, {}, '/v1/models', 'GET')).status, 200);
    assert.equal((await s.send(undefined, {}, '/', 'HEAD')).status, 200);
    assert.equal((await s.send(zlib.gzipSync(GOOD), { 'content-encoding': 'gzip' })).status, 200);
    assert.match(String(s.got.at(-1)), /\[\[Patient-1\]\]/);
    assert.equal(s.g.stats.unread, 0);
  } finally { s.stop(); }
});
test('a web page open in a browser cannot use the guard', async () => {
  const s = await setup();
  try {
    assert.equal((await s.send(GOOD, { origin: 'https://example.test' })).status, 403);
    assert.equal(s.got.length, 0);
  } finally { s.stop(); }
});
test('the AI service cannot send the chat on to another address', async () => {
  const s = await setup((q, r) => { r.writeHead(307, { location: 'http://elsewhere.example.test/' }); r.end(); });
  try {
    const r = await s.send(GOOD);
    assert.equal(r.status, 502);
    assert.equal(r.headers.location, undefined);
  } finally { s.stop(); }
});
