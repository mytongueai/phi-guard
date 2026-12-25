// node bench/run.mjs [bench/cases/final-set.jsonl] [--save] [--presidio <python with presidio-analyzer>]
// Counts how many planted details each tool hides completely, and how many ordinary things it hides by mistake. Invented people only.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { office, fill, csv, rng } from './fill.mjs';
const need = createRequire(import.meta.url),
  { createMasker } = need('../mask.js'),
  { peopleFromCsv } = need('../list.js');
const HERE = new URL('.', import.meta.url).pathname,
  args = process.argv.slice(2),
  pi = args.indexOf('--presidio'),
  py = pi >= 0 ? args.splice(pi, 2)[1] : null;
const si = args.indexOf('--save'),
  save = si >= 0 && args.splice(si, 1).length > 0;
const file = args[0] || path.join(HERE, 'cases/final-set.jsonl'),
  OUT = path.join(HERE, 'out');
fs.mkdirSync(OUT, { recursive: true });
const people = office(1224),
  cases = fill(
    fs
      .readFileSync(file, 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l)),
    people,
    77,
    3,
  ),
  list = (p) => ({ people: peopleFromCsv(csv(p)) });
const TOK = /\[\[(?:Patient|phone|ssn|date|id|text)-\d+(?:\.\d+)?\]\]/g;
// A day sheet of 40 patients: the ones in the text and others picked at random.
const pick = rng(5),
  daySheet = (c) => [...c.who, ...Array.from({ length: Math.max(0, 40 - c.who.length) }, () => people[Math.floor(pick() * people.length)])];
// Which characters of the original were hidden: the output is walked and every stand-in is put back by the guard itself.
function ours(roster, withDay) {
  return new Map(
    cases.map((c) => {
      const m = createMasker(withDay ? { people: [...roster.people, ...list(daySheet(c)).people.map((p) => ({ ...p, today: true }))] } : roster),
        out = m.mask(c.text, {}),
        spans = [];
      let at = 0,
        o = 0;
      for (const x of out.matchAll(TOK)) {
        at += x.index - o;
        const n = m.restore(x[0]).length;
        spans.push([at, at + n]);
        at += n;
        o = x.index + x[0].length;
      }
      if (m.restore(out) !== c.text) throw new Error('did not come back exactly: ' + c.id);
      return [c.id, spans];
    }),
  );
}
const tools = {
  "PHI Guard, live list and today's schedule": ours(list(people), true),
  'PHI Guard, live list': ours(list(people)),
  "PHI Guard, this morning's list": ours(list(people.filter((p) => !p.isNew))),
  'PHI Guard, no list': ours(undefined),
};
if (py) {
  fs.writeFileSync(OUT + '/people.json', JSON.stringify(people));
  const parts = 4,
    runs = Array.from({ length: parts }, (_, k) => {
      const f = (n) => `${OUT}/${n}-${k}.jsonl`;
      fs.writeFileSync(f('cases'), cases.filter((c, i) => i % parts === k).map((c) => JSON.stringify(c) + '\n').join('')); // prettier-ignore
      return new Promise((ok, no) =>
        spawn(py, [path.join(HERE, 'presidio.py'), f('cases'), OUT + '/people.json', f('presidio')], { stdio: ['ignore', 'inherit', 'inherit'] }).on(
          'exit',
          (code) => (code ? no(new Error('Presidio stopped')) : ok(f('presidio'))),
        ),
      );
    });
  const rows = (await Promise.all(runs)).flatMap((f) =>
    fs
      .readFileSync(f, 'utf8')
      .trim()
      .split('\n')
      .map((l) => JSON.parse(l)),
  );
  tools['Presidio, as it comes'] = new Map(rows.map((x) => [x.id, x.default]));
  tools['Presidio, with the same list'] = new Map(rows.map((x) => [x.id, x.list]));
  tools['Presidio, set up for this job, same list'] = new Map(rows.map((x) => [x.id, x.job]));
}
const letter = /[\p{L}\p{N}]/u,
  KINDS = ['full name', 'phone', 'birth date', 'Social Security number', 'member or chart number', 'one name alone'],
  result = {};
for (const [name, hits] of Object.entries(tools)) {
  const by = {},
    style = {},
    add = (o, k, ok) => {
      const e = o[k] || (o[k] = [0, 0]);
      e[1]++;
      if (ok) e[0]++;
    };
  let clean = 0,
    wrong = 0,
    ordinary = 0;
  for (const c of cases) {
    const cover = new Uint8Array(c.text.length);
    for (const [a, b] of hits.get(c.id)) cover.fill(1, a, b);
    let all = true;
    for (const s of c.spans) {
      let ok = true;
      for (let i = s.a; i < s.b; i++) if (!cover[i] && letter.test(c.text[i])) ok = false;
      add(by, s.kind, ok);
      if (s.kind !== 'one name alone') {
        add(by, 'all but one name alone', ok);
        add(style, c.style, ok);
      }
      if (!ok) all = false;
    }
    for (const [a, b] of c.keep) {
      ordinary++;
      for (let i = a; i < b; i++)
        if (cover[i]) {
          wrong++;
          break;
        }
    }
    if (all) clean++;
  }
  result[name] = { by, style, clean, texts: cases.length, wrong, ordinary };
}
const pct = (e) => (e ? ((100 * e[0]) / e[1]).toFixed(1) + '%' : '-'),
  cols = [...KINDS, 'all but one name alone'];
console.log('Texts: ' + cases.length + ' (' + path.basename(file) + ')\n');
console.log('| Tool | ' + cols.join(' | ') + ' | ordinary things hidden by mistake |');
console.log('|---|' + cols.map(() => '---').join('|') + '|---|');
for (const [n, r] of Object.entries(result))
  console.log('| ' + n + ' | ' + cols.map((k) => pct(r.by[k])).join(' | ') + ' | ' + pct([r.wrong, r.ordinary]) + ' |');
console.log('\nHow many of each: ' + cols.map((k) => k + ' ' + result[Object.keys(result)[0]].by[k][1]).join(', '));
console.log('\nBy kind of text (all but one name alone):');
for (const [n, r] of Object.entries(result))
  console.log(
    '  ' +
      n +
      ': ' +
      Object.entries(r.style)
        .map(([k, e]) => k + ' ' + pct(e))
        .join(', '),
  );
// --save: the numbers shown on the project page
if (save) {
  const share = (e) => (e ? Math.round((1000 * e[0]) / e[1]) / 10 : null);
  const tools = Object.fromEntries(
    Object.entries(result).map(([n, r]) => [
      n,
      { ...Object.fromEntries(cols.map((k) => [k, share(r.by[k])])), 'hidden by mistake': share([r.wrong, r.ordinary]) },
    ]),
  );
  const counts = {
    ...Object.fromEntries(cols.map((k) => [k, Object.values(result)[0].by[k][1]])),
    'ordinary things': Object.values(result)[0].ordinary,
  };
  fs.writeFileSync(
    path.join(HERE, 'results.json'),
    JSON.stringify({ set: path.basename(file), sentences: cases.length / 3, texts: cases.length, people: people.length, counts, tools }, null, 2) +
      '\n',
  );
}
