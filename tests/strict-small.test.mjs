// A lone first or last name typed in small letters, for somebody on today's schedule. No other half stands near it. Through the real command. Invented people.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { service, ROOT } from './helpers.mjs';
let s; test.before(async () => { s = await service(); }); test.after(() => s.stop());
test('a lone name in small letters is hidden for somebody on today\'s schedule, and only for them', () => {
  const list = s.file('small-all.csv', 'LName,FName\nVantrell,Dana\nQuillfeather,Grace\n'), day = s.file('small-day.csv', 'LName,FName\nVantrell,Dana\n');
  const say = (t) => spawnSync(process.execPath, ['cli.js', 'check', '-', '--list', list, '--today', day], { cwd: ROOT, input: t, encoding: 'utf8', timeout: 20000, env: { ...process.env, HOME: s.tmp } }).stdout;
  assert.ok(!say('text dana the lab is running late').includes('dana')); assert.ok(!say('what does n362 mean on vantrells eob').includes('vantrell')); assert.ok(say('text grace the lab is running late').includes('text grace the lab'));
});
