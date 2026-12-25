// The same person, written the many ways a list and a chat write them. Every case goes through the real command. Every person here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { service } from './helpers.mjs';
let s; test.before(async () => { s = await service(); }); test.after(() => s.stop());
const hides = async (g, text, words) => { const sent = await g.say(text); for (const w of words) assert.ok(!sent.includes(w), JSON.stringify(text) + ' was sent as ' + JSON.stringify(sent)); return sent; };

test('a detail hidden once stays hidden when the chat history comes round again, even a name that is an everyday word or two letters', async () => {
  const g = await s.guard('LName,FName\nBrown,James\nLi,Amy\n'), rows = 'Brown\tJames\t9:00\nLi\tAmy\t9:30';
  s.answer((b) => { const t = JSON.parse(b).messages[0].content.match(/\[\[Patient-[\d.]+\]\]/g) || []; return [{ type: 'text', text: 'Booking ' + t[0] + ' and ' + t[2] + '.' }, ...[0, 2].map((i) => ({ type: 'tool_use', id: 't' + i, name: 'Write', input: { lname: t[i], fname: t[i + 1] } }))]; });
  const first = await g.send([{ role: 'user', content: rows }]); s.answer(null);
  assert.deepEqual(first.shown.content.slice(1).map((c) => c.input), [{ lname: 'Brown', fname: 'James' }, { lname: 'Li', fname: 'Amy' }]);
  const again = await g.send([{ role: 'user', content: rows }, { role: 'assistant', content: first.shown.content }, { role: 'user', content: 'ok' }]);
  assert.ok(!/Brown|James|"Li"|Li\b|Amy/.test(JSON.stringify(again.sent.messages)), JSON.stringify(again.sent.messages));
});
test('relatives who share a last name', async () => {
  const g = await s.guard('LName,FName\nQuillfeather,Maria\nQuillfeather,Jose\n');
  await hides(g, 'Maria and Jose Quillfeather, recall overdue', ['Maria', 'Jose']);
  const h = await s.guard('LName,FName\nQuillfeather,Maria\nQuillfeather,Jose\n');
  await hides(h, 'Maria Quillfeather and her husband Jose', ['Maria', 'Jose']);
});
test('a list saved by Excel in its other text formats', async () => {
  const rows = 'Last Name\tFirst Name\r\nVantrell\tTheo\r\nNúñez\tJosé\r\n';
  for (const [name, body] of [['utf16', Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(rows, 'utf16le')])], ['windows', Buffer.from(rows.replaceAll('\t', ','), 'latin1')], ['semicolons', Buffer.from(rows.replaceAll('\t', ';'))]]) { const g = await s.guard(body); await hides(g, name + ': Theo Vantrell and José Núñez', ['Vantrell', 'Núñez']); }
});
test('two-part first names, Jr, middle initials and nicknames in the list', async () => {
  const g = await s.guard('LName,FName\nVantrell,Mary Jo\nOsterwick Jr,Theo\nGarcia Lopez,Ana\n');
  await hides(g, 'Vantrell\tMary Jo\t9:00', ['Vantrell', 'Mary Jo']); await hides(g, 'Osterwick\tTheo', ['Osterwick', 'Theo']); await hides(g, 'Theo Osterwick called', ['Osterwick']); await hides(g, 'Ana Garcia called', ['Ana', 'Garcia']);
  const h = await s.guard('Name\n"Pellworth, Theo J"\n"Marrowby, Theodore (Teddy)"\nJuan Carlos Vantrell\n');
  await hides(h, 'Theo Pellworth - crown seat', ['Pellworth']); await hides(h, 'Theodore Marrowby called', ['Marrowby']); await hides(h, 'Teddy Marrowby called', ['Teddy', 'Marrowby']); await hides(h, 'Theo J. Pellworth', ['Pellworth']); await hides(h, 'Juan Carlos Vantrell came in. Vantrell needs a crown', ['Vantrell']);
});
test('capitals, accents and apostrophes need not match the list', async () => {
  const g = await s.guard("LName,FName\nVANTRELL,THEO\nDe La Cruz,Ines\nNúñez,José\nO'Brannigan,Kit\nSTRØM,Liv\n");
  for (const [t, w] of [['Vantrell\tTheo', ['Vantrell', 'Theo']], ['{"last":"de la Cruz","first":"Ines"}', ['Cruz', 'Ines']], ['Jose Nunez called', ['Nunez']], ['José Núñez called'.normalize('NFD'), ['Nu']], ['Kit O\u2019Brannigan called', ['Brannigan']], ["Kit O'Brannigan's crown", ['Brannigan']], ['Liv Strom', ['Strom']], ['{"LName":"N\\u00fa\\u00f1ez","FName":"Jos\\u00e9"}', ['ez"', 'Jos']], ['theo_vantrell_intake.pdf and theo.vantrell@example.com', ['vantrell']]]) await hides(g, t, w);
});
test('Social Security and phone numbers in their other written forms', async () => {
  const g = await s.guard('LName,FName,SSN,WirelessPhone\nVantrell,Theo,219-09-9999,(512) 555-0142\n');
  for (const [t, w] of [['SSN: 123456789', '123456789'], ['ssn 123 45 6789', '123 45 6789'], ['"SSN":"219099999"', '219099999'], ['ref 219099999 on file', '219099999'], ['call +15125550142', '5550142'], ['text 512.555.0142', '555.0142']]) await hides(g, t, [w]);
  const keep = 'Claim 123456789012, NPI 1234567893, invoice 219099998'; assert.equal(await g.say(keep), keep);
});
test('a row that cannot be used is counted out loud, its numbers are still covered, and it never stops the guard', async () => {
  const g = await s.guard('LName,FName,WirelessPhone\nVantrell,Theo,\n-,Kit,5125550142\nPellworth,,\n.,.,\n');
  assert.match(g.said.text, /3 rows/); assert.ok(!/Pellworth|Kit/.test(g.said.text), 'printed from the list'); await hides(g, 'call 512-555-0142', ['555-0142']);
  fs.appendFileSync(g.file, '-,-,\nMarrowby,Ines,\n'); await hides(g, 'Ines Marrowby and Theo Vantrell', ['Marrowby', 'Vantrell']); assert.ok(g.alive());
});
test('two people are never shown to the AI as one', async () => {
  const g = await s.guard('LName,FName\nQuillfeather,Maria\nVantrell,Maria\n'), t = await g.say('Maria Quillfeather 9am. Maria Vantrell 10am: Vantrell allergic to latex, tell Maria to premed');
  const n = [...t.matchAll(/\[\[Patient-(\d+)/g)].map((x) => x[1]); assert.equal(n.length, 4, t); assert.notEqual(n[0], n[1]); assert.equal(n[2], n[1]); assert.equal(n[3], n[1], t);
  const h = await s.guard('LName,FName,Preferred\nVantrell,Robert,Bob\nVantrell,Bob,\n'), u = await h.say('Robert Vantrell has an allergy. Bob Vantrell does not.');
  const k = [...u.matchAll(/\[\[Patient-(\d+)/g)].map((x) => x[1]); assert.notEqual(k[0], k[1], u);
});
test('the same phone or birth date written two ways is shown to the AI as the same one', async () => {
  const g = await s.guard('LName,FName\nVantrell,Theo\n'), t = await g.say('DOB 04/09/1971, phone 512-555-0142. Second form: born 1971-04-09, phone (512) 555-0142.');
  const d = [...t.matchAll(/\[\[(date|phone)-(\d+)/g)].map((x) => x[1] + x[2]); assert.deepEqual(d, ['date1', 'phone1', 'date1', 'phone1'], t);
});
test('ordinary words stay readable', async () => {
  const g = await s.guard('LName,FName\nBrown,James\nLi,Amy\nRead,Mark\nPatient,New\nHope,Mina\nCruz,Will\n');
  for (const keep of ['mark_read and mark.read are set for each new patient exam', 'Brown spots on tooth 14', '<li>one</li> LI and li', 'New patient special: will price the crown', 'Hope this helps, James']) assert.equal(await g.say(keep), keep);
  const t = await g.say('Mina Hope is here. Hope this helps.'); assert.ok(t.endsWith('is here. Hope this helps.'), t);
});
test('tools that open your own records get the real name; web lookups do not', async () => {
  const g = await s.guard('LName,FName\nVantrell,Theo\n'), names = ['mcp__pms__fetch_patient', 'mcp__ehr__navigate_to_patient', 'WebSearch', 'mcp__fetch__fetch', 'mcp__playwright__browser_navigate'];
  s.answer(() => names.map((name, i) => ({ type: 'tool_use', id: 't' + i, name, input: { q: '[[Patient-1]]' } }))); const r = await g.send([{ role: 'user', content: 'Theo Vantrell' }]); s.answer(null);
  assert.deepEqual(r.shown.content.map((c) => c.input.q), ['Theo Vantrell', 'Theo Vantrell', '[[Patient-1]]', '[[Patient-1]]', '[[Patient-1]]']);
});
