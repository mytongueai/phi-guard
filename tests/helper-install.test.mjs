// Getting the helper: every program it brings along is a fixed version with a fingerprint, and npm is told to accept nothing else.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const { installRuntime } = createRequire(import.meta.url)('../helper.js');
test('npm installs only the listed versions, each with its fingerprint, and runs none of their scripts', { skip: process.platform === 'win32' }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'npm-')), bin = path.join(dir, 'bin'), to = path.join(dir, 'helper'), old = process.env.PATH; fs.mkdirSync(bin); fs.mkdirSync(to);
  fs.writeFileSync(path.join(bin, 'npm'), '#!/bin/sh\necho "$@" > asked.txt\ncp package-lock.json saw.json\n', { mode: 0o755 });
  process.env.PATH = bin + path.delimiter + old; try { installRuntime(to); } finally { process.env.PATH = old; }
  assert.match(fs.readFileSync(path.join(to, 'asked.txt'), 'utf8'), /^ci .*--ignore-scripts/);
  const all = Object.entries(JSON.parse(fs.readFileSync(path.join(to, 'saw.json'), 'utf8')).packages).filter(([k]) => k); assert.ok(all.length > 5);
  for (const [k, v] of all) { assert.match(v.integrity || '', /^sha512-/, k); assert.match(v.resolved, /^https:\/\/registry\.npmjs\.org\//, k); }
});
