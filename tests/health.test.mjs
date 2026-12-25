// The launcher must know the thing answering on its port is the guard, not another program. The guard answers /phi/health itself and never passes that on.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
test('the guard says it is the guard, and the provider never sees the question', async () => {
  let hits = 0; const upstream = http.createServer((req, res) => { hits++; res.writeHead(404); res.end(); });
  await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
  const gw = spawn(process.execPath, ['cli.js', 'serve', '--upstream', 'http://127.0.0.1:' + upstream.address().port, '--port', '0'], { cwd: ROOT });
  try {
    const base = await new Promise((res, rej) => { let out = ''; const t = setTimeout(() => rej(new Error('did not start: ' + out)), 8000); gw.stdout.on('data', (d) => { out += d; const m = out.match(/127\.0\.0\.1:(\d+)/); if (m) { clearTimeout(t); res('http://127.0.0.1:' + m[1]); } }); });
    const r = await fetch(base + '/phi/health'); assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { phi_guard: 'chat' });
    assert.equal(hits, 0);
  } finally { gw.kill(); upstream.close(); }
});
