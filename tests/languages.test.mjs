// The chat setting across the languages we work in: code is left exactly as written; a patient detail inside a comment or a string is still swapped. Invented people only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const { createMasker } = createRequire(import.meta.url)('../mask.js');
const roster = { people: [{ first: 'Odalys', last: 'Brenner', ids: ['HX-204417'] }] };

const CLEAN = {
  javascript: "const total = rows.slice(0, 100).reduce((a, r) => a + r.amount * 1.0825, 0); // v2.14.3, port 8787, 2026-03-01\nfetch('http://127.0.0.1:8787/v1/messages', { headers: { 'x-id': 'a1b2c3d4-0000-4111-8222-333344445555' } });",
  typescript: "export function born(p: Patient): number { return new Date(p.dob).getFullYear(); }\ntype Member = { id: string; policy: number; phone?: string };\nconst MAX_RETRIES = 3, TIMEOUT_MS = 120000;",
  python: "def member_id(row: dict) -> str:\n    return f\"{row['prefix']}-{row['seq']:06d}\"\nrows = df[df['dob'] >= '1970-01-01'].head(500)  # 415 rows, 555 cols",
  sql: "SELECT p.PatNum, p.Birthdate, COUNT(*) FROM patient p JOIN claim c ON c.PatNum = p.PatNum WHERE c.DateSent >= '2026-01-01' AND p.PatNum IN (10432, 10433) GROUP BY 1, 2 LIMIT 100;",
  shell: "git log --since=2026-12-01 --oneline | head -20 && curl -s localhost:8787/health; chmod 600 ~/.config/phi-guard/token; kill -9 41555; sleep 120",
  swift: "struct Patient: Codable { let id: UUID; var dob: Date; var phone: String? }\nlet born = Calendar.current.component(.year, from: patient.dob)\nlet limit = 555_0142",
  spanish: "La cita es el martes a las 9:10. Necesita una limpieza y una corona en el diente 19. Total 1.250,00 por 3 visitas.",
};
for (const [lang, code] of Object.entries(CLEAN)) test(lang + ': clean text is not changed', () => {
  const counts = {}; assert.equal(createMasker(roster).mask(code, counts), code); assert.deepEqual(counts, {});
});

const DIRTY = {
  javascript: ["// repro from Odalys Brenner's chart, DOB 02/11/1964\nconst phone = '(602) 555-0188';", ['Odalys', 'Brenner', '02/11/1964', '555-0188']],
  typescript: ["const fixture: Member = { id: 'HX-204417', phone: '602-555-0188' }; // Brenner, Odalys", ['HX-204417', '555-0188', 'Odalys']],
  python: ["# born 1964-02-11, SSN 078-05-1120\npatient = {'name': 'Odalys Brenner', 'member id': 'QT88120045'}", ['1964-02-11', '078-05-1120', 'Odalys', 'QT88120045']],
  sql: ["-- chart #HX-204417\nSELECT * FROM patient WHERE LName = 'Brenner' AND FName = 'Odalys' AND HmPhone = '(602)555-0188';", ['HX-204417', '555-0188']],
  shell: ["grep -ri \"Odalys Brenner\" notes/ # she called from 602.555.0188", ['Odalys', '555.0188']],
  swift: ["let p = Patient(name: \"Odalys Brenner\", phone: \"+1 602 555 0188\") // date of birth: Feb 11, 1964", ['Odalys', '555 0188', 'Feb 11, 1964']],
  spanish: ["Odalys Brenner llamó. Nacida el 11 de febrero de 1964, teléfono (602) 555-0188, número de póliza QT88120045.", ['Odalys', '11 de febrero de 1964', '555-0188', 'QT88120045']],
};
for (const [lang, [text, gone]] of Object.entries(DIRTY)) test(lang + ': details in comments and strings are swapped and come back', () => {
  const m = createMasker(roster), out = m.mask(text, {});
  for (const v of gone) assert.ok(!out.includes(v), 'still there: ' + v + ' in ' + out);
  assert.equal(m.restore(out).replace(/Odalys Brenner/g, 'X').replace(/Brenner, Odalys/g, 'X'), text.replace(/Odalys Brenner/g, 'X').replace(/Brenner, Odalys/g, 'X'));
});
