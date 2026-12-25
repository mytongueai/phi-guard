// Runs the real command against a stand-in AI service on this computer.
import http from 'node:http';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export async function service() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'phi-test-')), running = [];
  let last = '', reply = null;
  const ai = http.createServer((q, s) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => { if (b) last = b; s.writeHead(200, { 'content-type': 'application/json' }); s.end(JSON.stringify({ role: 'assistant', content: reply ? reply(last) : [{ type: 'text', text: 'ok' }] })); }); });
  await new Promise((r) => ai.listen(0, '127.0.0.1', r));
  let n = 0;
  return {
    tmp, address: 'http://127.0.0.1:' + ai.address().port,
    answer: (f) => { reply = f; },
    file(name, body) { const f = path.join(tmp, name); fs.writeFileSync(f, body); return f; },
    async guard(list) {
      const file = this.file('list' + n++ + '.csv', list), g = spawn(process.execPath, ['cli.js', 'serve', '--upstream', this.address, '--port', '0', '--list', file], { cwd: ROOT }); running.push(g);
      const said = { text: '' }, url = await new Promise((ok, no) => { const t = setTimeout(() => no(new Error('did not start: ' + said.text)), 20000), see = (d) => { said.text += d; const m = said.text.match(/127\.0\.0\.1:(\d+)/); if (m) { clearTimeout(t); ok('http://127.0.0.1:' + m[1]); } }; g.stdout.on('data', see); g.stderr.on('data', see); g.on('exit', () => { clearTimeout(t); no(new Error('stopped: ' + said.text)); }); });
      const send = async (messages) => { const r = await fetch(url + '/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ messages }) }); return { sent: JSON.parse(last), shown: JSON.parse(await r.text()) }; };
      return { file, said, send, alive: () => g.exitCode === null, say: async (text) => (await send([{ role: 'user', content: text }])).sent.messages[0].content };
    },
    stop() { running.forEach((g) => g.kill()); ai.close(); fs.rmSync(tmp, { recursive: true, force: true }); },
  };
}
