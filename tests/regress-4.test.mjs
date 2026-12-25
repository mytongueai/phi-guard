// Findings from the fourth blind review (2026-12-24). Invented people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const need = createRequire(import.meta.url), { createMasker } = need('../mask.js'), { maskRequest } = need('../proxy.js');
const roster = { people: [{ name: 'Dana Quillfeather', ids: ['XKT884201'] }, { name: 'mina vale' }, { name: 'Élodie Marchetterie' }] };
const gone = (t, v) => { const m = createMasker(roster), out = m.mask(t, {}); assert.ok(!out.includes(v), 'left in: ' + out); assert.equal(m.restore(out), t); };
test('a member or record number written with nothing between it and its word', () => { for (const t of ['MRN123456 on file', 'MRN00123456', 'see chart1234567.']) gone(t, t.match(/\d+/)[0]); });
test('a listed name or number right after an escape written out as text', () => {
  for (const t of ['{"note": "\\u201cDana Quillfeather\\u201d"}', 'seen\\u2014Dana Quillfeather', 'x \\u0022Dana Quillfeather\\u0022', 'x \\u003cDana Quillfeather\\u003e', 'x \\u000aDana Quillfeather', 'Dana\\u0020Quillfeather', '\\u2022 Dana Quillfeather']) gone(t, 'Quillfeather');
  gone('id \\u0022XKT884201\\u0022', 'XKT884201'); gone('\\u00c9lodie Marchetterie', 'Marchetterie'); gone('\\u201c\\u00c9lodie Marchetterie\\u201d', 'Marchetterie');
});
test('a six-digit chart number stays out when it turns up bare, a round constant does not spread', () => {
  const m = createMasker(roster), out = maskRequest(JSON.stringify({ messages: [{ role: 'user', content: 'chart number 100234' }, { role: 'user', content: 'open 100234 please' }, { role: 'user', content: 'MAX_PATIENT = 100000; wait(100000)' }] }), m, {});
  assert.ok(!out.includes('100234')); assert.ok(out.includes('wait(100000)'));
});
test('a name that starts with m after a square bracket', () => gone('x [mina vale](u)', 'mina vale'));
