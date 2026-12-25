// Found by a separate review of the strict rule for today's patients. Invented people.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { createMasker } = createRequire(import.meta.url)('../mask.js');
const P = (first, last, today = true, more = {}) => ({ first, last, ...(today ? { today } : {}), ...more });
const run = (people, text) => { const m = createMasker({ people }), out = m.mask(text, {}); assert.equal(m.restore(out), text); return out; };
test('the rest of a two-part first name is hidden when its other part belongs to somebody else', () => {
  const out = run([P('Mary Jo', 'Vantrell'), P('Jo', 'Sorrelby', false)], 'Mary Jo Sorrelby is here'); assert.ok(!/Mary|Jo|Sorrelby/.test(out), out);
});
test('names of two letters, and names that are hardly ever ordinary words, are hidden in small letters', () => {
  for (const [p, t] of [[P('Wei', 'Ng'), 'ng is late'], [P('Li', 'Wu'), 'ask wu'], [P('Martin', 'Vantrell'), 'ask martin about it'], [P('Taylor', 'Quillfeather'), 'text taylor'], [P('Ralph', 'Harper'), 'ralph and harper']]) { const out = run([p], t); assert.ok(!/\bng\b|\bwu\b|martin|taylor|ralph|harper/.test(out), out); }
  assert.equal(run([P('Do', 'Vantrell')], 'do my teeth look ok'), 'do my teeth look ok');
});
test('one part of a two-part name is hidden alone, but not the small words inside it', () => {
  const people = [P('Jo Ann', 'Garcia Li'), P('Pilar', 'De La Vance')], out = run(people, 'Jo is here. Mr. Li too. La Jolla Dental, De Soto Ave.');
  assert.ok(!/Jo is|Li too/.test(out), out); assert.ok(out.includes('La Jolla Dental, De Soto Ave.'), out);
});
test('a plural in es is hidden, and "this" is not the plural of Thi', () => {
  assert.ok(!/Branch/.test(run([P('Theo', 'Branch')], 'Two Branches at 11:00'))); assert.equal(run([P('Thi Mai', 'Tran')], 'this is this. This too.'), 'this is this. This too.');
});
test('a nickname or an earlier last name that arrives later is learned', () => {
  const m = createMasker({ people: [P('William', 'Vantrell')] }); m.mask('hello there', {}); m.update({ people: [P('William', 'Vantrell', true, { preferred: 'Billy' })] });
  assert.ok(!m.mask('Billy called', {}).includes('Billy'));
});
test('two patients share an everyday first name: it is the one just named, not the one on the schedule', () => {
  const out = run([P('Grace', 'Hollowell', false), P('Grace', 'Marrowby')], 'Grace Hollowell called. Is Grace here?'), who = [...out.matchAll(/Patient-(\d+)/g)].map((x) => x[1]);
  assert.equal(who.length, 2, out); assert.equal(who[0], who[1], out);
});
