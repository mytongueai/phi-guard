// The commands a person types: claude, check, demo, help, and the page try-it.html. Every person here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), CLI = path.join(ROOT, 'cli.js');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'phi-cmd-')), HOME = path.join(TMP, 'home'), BIN = path.join(TMP, 'bin'), LIST = path.join(TMP, 'patients.csv');
fs.mkdirSync(path.join(HOME, '.claude'), { recursive: true }); fs.mkdirSync(BIN); fs.writeFileSync(LIST, 'LName,FName,WirelessPhone\nQuillfeather,Dana,5125550142\n');
const NOTE = 'Dana Quillfeather called from 512-555-0142 about D2740.';
// Stands in for the claude command: reads the settings it was handed, sends one message to the address in them, prints the reply, leaves with code 7.
fs.writeFileSync(path.join(BIN, 'claude'), '#!' + process.execPath + '\nconst fs=require("fs"),a=process.argv.slice(2),i=a.indexOf("--settings"),u=JSON.parse(fs.readFileSync(a[i+1],"utf8")).env.ANTHROPIC_BASE_URL;fs.writeFileSync(process.env.TRACE,JSON.stringify({u,file:a[i+1],rest:a.filter((x,k)=>k!==i&&k!==i+1)}));if(process.env.QUIET)process.exit(0);fetch(u+"/v1/messages",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({messages:[{role:"user",content:process.env.NOTE}]})}).then(r=>r.json()).then(j=>{console.log("SCREEN: "+j.content[0].text);process.exit(7)});\n', { mode: 0o755 });
const seen = []; const ai = http.createServer((q, s) => { let b = ''; q.on('data', (c) => { b += c; }); q.on('end', () => { seen.push(b); s.writeHead(200, { 'content-type': 'application/json' }); s.end(JSON.stringify({ content: [{ type: 'text', text: JSON.parse(b).messages[0].content }] })); }); });
let up; test.before(async () => { await new Promise((r) => ai.listen(0, '127.0.0.1', r)); up = 'http://127.0.0.1:' + ai.address().port; }); test.after(() => { ai.close(); fs.rmSync(TMP, { recursive: true, force: true }); });
const TRACE = path.join(TMP, 'trace.json');
function run(args, opt = {}) {
  const env = { ...process.env, HOME, USERPROFILE: HOME, PATH: BIN + path.delimiter + process.env.PATH, TRACE, NOTE, ...opt.env }; for (const k of ['ANTHROPIC_BASE_URL', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX', 'CLAUDE_CODE_USE_FOUNDRY', 'PHI_GUARD_LIST']) if (!(opt.env && k in opt.env)) delete env[k];
  if (opt.settings !== undefined) fs.writeFileSync(path.join(HOME, '.claude/settings.json'), typeof opt.settings === 'string' ? opt.settings : JSON.stringify({ env: opt.settings }));
  return new Promise((ok) => { const c = spawn(process.execPath, [CLI, ...args], { env }); let o = '', e = ''; c.stdout.on('data', (d) => { o += d; }); c.stderr.on('data', (d) => { e += d; }); c.on('exit', (code) => setTimeout(() => ok({ code, o, e }), 50)); if (opt.input !== undefined) c.stdin.end(opt.input); else c.stdin.end(); });
}
test('phi-guard claude: the AI service gets stand-ins, the screen shows the real note, and a receipt says what stayed here', async () => {
  seen.length = 0; const r = await run(['claude', '--list', LIST, '--model', 'opus', '-p', 'hi'], { settings: { ANTHROPIC_BASE_URL: up } });
  assert.equal(seen.length, 1, r.e); assert.ok(!/Quillfeather|555-0142/.test(seen[0]), 'sent: ' + seen[0]); assert.ok(seen[0].includes('D2740'));
  assert.ok(r.o.includes('SCREEN: ' + NOTE), r.o); assert.equal(r.code, 7, 'the exit code was not passed on');
  const t = JSON.parse(fs.readFileSync(TRACE, 'utf8')); assert.deepEqual(t.rest, ['--model', 'opus', '-p', 'hi']);
  assert.match(r.e, /1 name\b/); assert.match(r.e, /1 phone/); assert.ok(!/Quillfeather|0142/.test(r.e), 'the receipt shows a detail');
  await assert.rejects(fetch(t.u + '/phi/health'), 'the guard is still running after the chat ended'); assert.equal(fs.existsSync(t.file), false, 'its settings file was left behind');
});
test('phi-guard claude: says so when nothing went through the guard, and when there is no patient list', async () => {
  const r = await run(['claude'], { settings: { ANTHROPIC_BASE_URL: up }, env: { QUIET: '1' } }); assert.match(r.e, /no patient list/i); assert.match(r.e, /nothing went through/i);
});
test('phi-guard claude: refuses to open a chat it could not guard', async () => {
  for (const [args, settings, why] of [[['claude'], '{broken', /settings/i], [['claude'], { CLAUDE_CODE_USE_BEDROCK: '1' }, /bedrock/i], [['claude', '--settings', 'x.json'], { ANTHROPIC_BASE_URL: up }, /--settings/], [['claude', '--list', path.join(TMP, 'nope.csv')], { ANTHROPIC_BASE_URL: up }, /cannot be read|could not be read/i]]) {
    fs.rmSync(TRACE, { force: true }); const r = await run(args, { settings }); assert.notEqual(r.code, 0, args.join(' ') + ' opened a chat'); assert.match(r.e, why); assert.equal(fs.existsSync(TRACE), false, 'claude was started');
  }
});
test('phi-guard check: shows a file as the AI would see it and sends nothing', async () => {
  seen.length = 0; const f = path.join(TMP, 'note.txt'); fs.writeFileSync(f, NOTE); const a = await run(['check', f, '--list', LIST]), b = await run(['check', '-', '--list', LIST], { input: NOTE });
  for (const r of [a, b]) { assert.equal(r.code, 0, r.e); assert.equal(r.o.trim(), '[[Patient-1]] called from [[phone-1]] about D2740.'); assert.match(r.e, /1 name\b.*1 phone/); } assert.equal(seen.length, 0);
  assert.equal(fs.readFileSync(f, 'utf8'), NOTE, 'the file was changed');
});
test('phi-guard demo and help: plain text when not in a terminal, and the demo is the real guard at work', async () => {
  const d = await run(['demo']); assert.equal(d.code, 0, d.e); assert.match(d.o, /\[\[Patient-1\]\]/); assert.match(d.o, /\[\[phone-1\]\]/); assert.ok(!d.o.includes('\u001b['), 'colour codes in plain output'); assert.match(d.o, /invented/i);
  const h = await run(['help']); for (const w of ['claude', 'check', 'demo', '--list']) assert.ok(h.o.includes(w)); const bad = await run(['cluade']); assert.equal(bad.code, 2); assert.match(bad.e, /help/);
});
test('try-it.html holds the same code as the guard and is not allowed to reach the internet', () => {
  const h = fs.readFileSync(path.join(ROOT, 'try-it.html'), 'utf8'); const csp = (h.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
  assert.match(csp, /default-src 'none'/); assert.ok(!/connect-src|https?:/.test(csp), csp); assert.ok(!/<(?:script|link|img|iframe)[^>]+(?:src|href)=/i.test(h), 'loads something');
  assert.ok(h.includes(fs.readFileSync(path.join(ROOT, 'mask.js'), 'utf8').trim()), 'try-it.html is out of date: run npm run build');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'art/build.mjs'), '--check'], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr);
});
