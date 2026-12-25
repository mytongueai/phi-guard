// Leftovers from the fifth blind review (2026-12-24, nothing critical or high). Invented people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { createMasker } = createRequire(import.meta.url)('../mask.js');
const roster = { people: [{ name: 'Dana Quillfeather' }] };
const gone = (t, v) => { const m = createMasker(roster), out = m.mask(t, {}); assert.ok(!out.includes(v), 'left in: ' + out); assert.equal(m.restore(out), t); };
test('a number joined to its word, after an escape, a colour code or a slash', () => { for (const t of ['{"o":"id\\nMRN123456"}', 'a\\tMRN123456', 'x\\u000aMRN123456', '\u001b[1mMRN123456\u001b[0m', '/records/mrn123456']) gone(t, '123456'); });
test('a colour reset written out as text does not hide what follows', () => { gone('x\\u001b[mDana Quillfeather', 'Quillfeather'); gone('x\\u001b[m512-555-0142', '555-0142'); });
test('a date in a file name after the word chart is not a chart number', () => { const t = 'see chart2024-01-15.csv const d="2024-01-15"'; assert.equal(createMasker(roster).mask(t, {}), t); });
