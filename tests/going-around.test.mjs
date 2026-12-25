// Ways a chat could go around the guard, or the receipt could say more than is true. A stand-in "claude" command is used. Every person here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { service, ROOT } from './helpers.mjs';
let s; test.before(async () => { s = await service(); }); test.after(() => s.stop());
const run = (script, args = []) => new Promise((ok) => {
  const bin = fs.mkdtempSync(path.join(s.tmp, 'bin')), home = fs.mkdtempSync(path.join(s.tmp, 'home')); fs.writeFileSync(path.join(bin, 'claude'), '#!' + process.execPath + '\n' + script, { mode: 0o755 });
  const list = s.file('people.csv', 'LName,FName\nVantrell,Theo\n'), env = { PATH: bin + ':' + process.env.PATH, HOME: home, TMPDIR: s.tmp, ANTHROPIC_BASE_URL: s.address };
  const p = spawn(process.execPath, [path.join(ROOT, 'cli.js'), 'claude', '--list', list, ...args], { cwd: home, env }); let out = ''; p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; }); p.on('exit', (code) => ok({ code, out }));
});
const base = "const url = JSON.parse(require('fs').readFileSync(process.argv[process.argv.indexOf('--settings') + 1])).env.ANTHROPIC_BASE_URL;";
test('a chat that would run somewhere else, or outlive the guard, is not opened', async () => {
  for (const a of [['--cloud', 'fix it'], ['--cloud=x'], ['--environment', 'e1'], ['--remote-control'], ['--bg', 'x'], ['--background']]) { const r = await run("console.log('OPENED')", a); assert.equal(r.code, 2, a + ': ' + r.out); assert.ok(!r.out.includes('OPENED')); assert.ok(r.out.includes(a[0].split('=')[0]), r.out); }
});
test('the receipt counts messages, not the connection check', async () => {
  const r = await run(base + "fetch(url, { method: 'HEAD' }).then(() => {})"); assert.match(r.out, /NOT guarded/, r.out);
  const q = await run(base + "fetch(url, { method: 'HEAD' }).then(() => fetch(url + '/v1/messages', { method: 'POST', body: JSON.stringify({ messages: [{ role: 'user', content: 'Theo Vantrell' }] }) })).then((x) => x.text())"); assert.match(q.out, /1 request went/, q.out); assert.match(q.out, /1 name/);
});
test('a receipt is printed whatever code Claude Code ends with', async () => { const r = await run('process.exit(127)'); assert.equal(r.code, 127); assert.match(r.out, /receipt/i); });
