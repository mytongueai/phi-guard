// What the second blind review found: tables, code, other date and number forms, awkward list files. Through the real command. Every person here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { service, ROOT } from './helpers.mjs';
let s; test.before(async () => { s = await service(); }); test.after(() => s.stop());
const hides = async (g, text, words) => { const sent = await g.say(text); for (const w of words) assert.ok(!sent.includes(w), JSON.stringify(text.slice(0, 200)) + ' was sent as ' + JSON.stringify(sent.slice(0, 300))); return sent; };
const who = (t) => [...t.matchAll(/\[\[Patient-(\d+)/g)].map((x) => x[1]);
const THEO = 'LName,FName,DOB,Phone,SSN\nVantrell,Theo,1975-01-15,614-555-0182,412-55-9831\n';

test('names in quotes with a letter in front, as SQL and Python write them', async () => {
  const g = await s.guard(THEO); for (const t of ["VALUES (N'Vantrell', N'Theo');", "[{u'LName': u'Vantrell', u'FName': u'Theo'}]", "(b'Vantrell', b'Theo')"]) await hides(g, t, ['Vantrell', 'Theo']);
});
test('in a table every row keeps its own person', async () => {
  const g = await s.guard('LName,FName\nBaldwin,Alice\nBaldwin,Peggy\nBales,Alice\nVantrell,Theo\nVantrell,Mina\nQuill,Theo\nQuill,Ada\n');
  for (const t of ['[{"LName":"Baldwin","FName":"Peggy"},{"LName":"Bales","FName":"Alice"}]', '| Vantrell | Theo |\n| Vantrell | Mina |', 'Vantrell\tTheo\nQuill\tAda', 'Vantrell, Theo\nVantrell, Mina', '"Vantrell","Theo"\n"Vantrell","Mina"']) {
    const out = await hides(g, t, ['Baldwin', 'Peggy', 'Bales', 'Alice', 'Vantrell', 'Theo', 'Mina', 'Quill', 'Ada']), n = who(out); assert.equal(out.split('\n').length, t.split('\n').length, out);
    if (n.length === 4) { assert.equal(n[0], n[1], out); assert.equal(n[2], n[3], out); } assert.equal(new Set(n).size, 2, out);
  }
});
test('a listed birth date, however the list or the chat writes it', async () => {
  const g = await s.guard(THEO); for (const d of ['1/15/75', '01/15/1975', 'Jan 15 1975', '15 Jan 1975', 'Jan. 15, 1975', 'January 15th, 1975', '19750115', '1.15.1975', 'JANUARY 15, 1975', '1975.01.15', '15-Jan-75', '1975-01-15T00:00:00']) await hides(g, 'seen ' + d + ' today', [d.slice(0, 10)]);
  for (const d of ['1/15/75', '15-Jan-1975', '19750115', '15.01.1975', '"Wednesday, January 15, 1975"']) await hides(await s.guard('LName,FName,DOB\nVantrell,Theo,' + d + '\n'), 'seen 01/15/1975 and 1975-01-15', ['1975']);
  const keep = 'Visit 11/04/2026, sent 2026-01-15, claim 20260115, version 1.15.2026'; assert.equal(await g.say(keep), keep);
});
test('listed phone and Social Security numbers with other marks between', async () => {
  const g = await s.guard(THEO); for (const v of ['412.55.9831', '412\u201355\u20139831', '412/55/9831', '614/555-0182', '614\u2013555\u20130182', '(614) - 555-0182', '614 - 555 - 0182', 'ph.6145550182']) await hides(g, 'see ' + v + ' ok', [v.slice(-4)]);
});
test('column headings people really use, in a spreadsheet or JSON, and a word where a number belongs', async () => {
  for (const [h, v] of [['Patient DOB', '1975-01-15'], ['Pt DOB', '1975-01-15'], ['Primary Phone', '6145550182'], ['Phone 1', '6145550182'], ['Phone (Mobile)', '6145550182'], ['Home #', '6145550182'], ['Telephone', '6145550182'], ['Contact Number', '6145550182'], ['Patient ID', 'VN88213'], ['Member #', 'VN88213'], ['Social', '412-55-9831'], ['SS#', '412-55-9831']]) await hides(await s.guard('Patient Last Name,Patient First Name,' + h + '\nVantrell,Theo,' + v + '\n'), 'see ' + v + ' ok, Theo Vantrell', [v, 'Vantrell']);
  await hides(await s.guard(JSON.stringify({ patients: [{ firstName: 'Theo', lastName: 'Vantrell', phone: '6145550182', dateOfBirth: '1975-01-15', chartNumber: 'VN88213' }] })), 'Theo Vantrell 614-555-0182 01/15/1975 VN88213', ['Vantrell', '0182', '1975', 'VN88213']);
  const g = await s.guard('LName,FName,Phone,Member ID\nVantrell,Theo,no phone,SELF PAY\n'), keep = 'SELF PAY, no phone, tooth 14'; assert.equal(await g.say(keep), keep);
});
test('a credential, a maiden name, a stray quote or a full nickname in the list', async () => {
  for (const c of ['DDS', 'MD', 'PhD', 'Esq.', 'V']) await hides(await s.guard('Name\n"Theo Vantrell, ' + c + '"\n'), 'Theo Vantrell called. Vantrell owes a copay.', ['Vantrell']);
  await hides(await s.guard('LName,FName,Preferred\nVantrell (Quillfeather),Mina,\nMarrowby,Theodore,Teddy Marrowby\n'), 'Mina Quillfeather and Mina Vantrell. Teddy Marrowby. Teddy waits.', ['Quillfeather', 'Vantrell', 'Teddy']);
  await hides(await s.guard('LName,FName,Note\nVantrell,Theo,"stray quote\nQuill,Ada,ok\nRoe,Mina,"ok"\n'), 'Theo Vantrell, Ada Quill, Mina Roe', ['Vantrell', 'Quill', 'Roe']);
});
test('apostrophes in every form, joined and split last names', async () => {
  const g = await s.guard("LName,FName\nO'Brannigan,Kit\nDe La Cruz,Ines\nSt. Claire,Ada\nMcAllister,Bo\n");
  for (const t of ["'O''Brannigan', 'Kit'", "'O\\'Brannigan', 'Kit'", 'Kit O&#39;Brannigan', 'Kit O&apos;Brannigan', 'Kit O\u2018Brannigan', 'Kit O`Brannigan', 'Kit O\u00b4Brannigan', 'Kit OBrannigan', "'O''Brannigan'  spoke to Kit"]) await hides(g, t, ['Brannigan']);
  await hides(g, 'Ines Delacruz, Ada Saint Claire, Bo Mc Allister, name=Ines%20De%20La%20Cruz', ['cruz', 'Cruz', 'Claire', 'Allister']);
});
test('a name stuck to a number or a word, once the patient was named', async () => { await hides(await s.guard(THEO), 'Theo Vantrell. xray_Vantrell2024.png, Vantrell-side, Theo-related, /' + 'files/Vantrell/scan/'.repeat(15), ['Vantrell', 'Theo']); });
test('a message too odd to read never goes out as it was, and the chat goes on', async () => {
  const g = await s.guard('LName,FName\nVantrell,Theo\nVantrell,Ae\n'); await hides(g, 'Theo Vantrell ' + 'a1'.repeat(4600000), ['Vantrell']); await hides(g, 'Ae Vantrell \u00c6', ['Vantrell']);
  const t0 = process.hrtime.bigint(); await hides(g, 'Theo Vantrell ' + "a'".repeat(400000), ['Vantrell']); assert.ok(Number(process.hrtime.bigint() - t0) / 1e9 < 20);
});
test('an empty patient list is refused even when there is a schedule, and the start says what was read', async () => {
  const run = (list) => spawnSync(process.execPath, ['cli.js', 'check', '-', '--list', s.file('e.csv', list), '--today', s.file('t.csv', 'Name\nAda Quill\n')], { cwd: ROOT, input: 'Theo Vantrell', encoding: 'utf8', timeout: 20000 });
  assert.equal(run('LName,FName\n').status, 2); const r = run(THEO.replace(',SSN', ',Shoe').replace(',412-55-9831', ',9')); assert.equal(r.status, 0); assert.match(r.stderr, /1 person/); assert.match(r.stderr, /birth dates/); assert.match(r.stderr, /no .*Social Security/i);
});
