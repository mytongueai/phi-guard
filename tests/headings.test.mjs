// What the third blind review found. Through the real command. Every person here is invented.
import test from 'node:test';
import assert from 'node:assert/strict';
import { service } from './helpers.mjs';
let s; test.before(async () => { s = await service(); }); test.after(() => s.stop());
const hides = async (g, text, words) => { const sent = await g.say(text); for (const w of words) assert.ok(!sent.includes(w), text + ' was sent as ' + sent); };
test('short column headings are understood, and columns that are not used are counted out loud', async () => {
  const g = await s.guard('Last Name,First Name,Pref Name,Bdate,Home Ph,Cell Phone,Soc Sec #,Medicaid ID,Shoe Size\nVantrell,Theo,Teddy,01/15/1975,5035550147,5035550199,512449081,88123456,9\n');
  await hides(g, 'Teddy Vantrell | 01/15/1975 | 5035550147 | 512449081 | 88123456', ['Teddy', '1975', '0147', '512449081', '88123456']); assert.match(g.said.text, /1 other column/);
  for (const h of ['Ph #', 'Contact']) await hides(await s.guard('LName,FName,' + h + '\nVantrell,Theo,5035550147\n'), 'see 5035550147', ['5035550147']);
  for (const h of ['Ins ID', 'Sub ID', 'Insurance ID #', 'Account #', 'Patient Account #']) await hides(await s.guard('LName,FName,' + h + '\nVantrell,Theo,88123456\n'), 'see 88123456', ['88123456']);
});
test('a first name that is also part of a last name does not hide its neighbor\'s mistake', async () => { await hides(await s.guard('LName,FName\nSt. John,John\nSt. John,Ed\n'), '1\tSt. John\tEd\tactive', ['John', 'Ed\t']); });
test('people who go by their second first name', async () => { await hides(await s.guard('LName,FName\nNguyen,Thi Mai\nGarcia,Maria Elena\nSmith,Mary Jo\n'), 'Mai Nguyen, Elena Garcia, Jo Smith', ['Mai', 'Nguyen', 'Elena', 'Garcia', 'Jo ', 'Smith']); });
