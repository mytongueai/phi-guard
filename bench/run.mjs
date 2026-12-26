// node bench/run.mjs [bench/cases/december-set.jsonl] [--helper ~/.phi-guard/helper] [--write] [--save] [--others bench/out/others.jsonl]
// Counts how many planted details each tool hides completely, and how many ordinary things it hides by mistake. Invented people only.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { office, fill, csv, rng } from './fill.mjs';
const need = createRequire(import.meta.url),
  { createMasker } = need('../mask.js'),
  { peopleFromCsv } = need('../list.js');
const HERE = new URL('.', import.meta.url).pathname,
  args = isMainThread ? process.argv.slice(2) : workerData.args,
  oi = args.indexOf('--others'),
  others = oi >= 0 ? args.splice(oi, 2)[1] : null;
const hi = args.indexOf('--helper'),
  helperDir = hi >= 0 ? path.resolve(args.splice(hi, 2)[1]) : null;
const si = args.indexOf('--save'),
  save = si >= 0 && args.splice(si, 1).length > 0;
const file = args.find((a) => !a.startsWith('--')) || path.join(HERE, 'cases/december-set.jsonl'),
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
const TOK = /\[\[(?:Patient|Person|phone|ssn|date|id|text)-\d+(?:\.\d+)?\]\]/g;
// A day sheet of 40 patients: the ones in the text and others picked at random.
const pick = rng(5),
  daySheet = (c) => [...c.who, ...Array.from({ length: Math.max(0, 40 - c.who.length) }, () => people[Math.floor(pick() * people.length)])];
for (const c of cases) c.day = daySheet(c);
// --write: the texts, the people and the day sheets, for others.py to read. It runs the other tools on the same texts.
if (args.includes('--write')) {
  fs.writeFileSync(OUT + '/people.json', JSON.stringify(people));
  fs.writeFileSync(OUT + '/cases.jsonl', cases.map((c) => JSON.stringify({ id: c.id, text: c.text, day: c.day.map((p) => [p.first, p.last]) }) + '\n').join(''));
  console.log('Wrote ' + cases.length + ' texts to bench/out');
  process.exit(0);
}
// Which characters of the original were hidden: the output is walked and every stand-in is put back by the guard itself.
let saw = new Map();
if (helperDir && isMainThread) {
  const h = await need('../helper.js').openHelper(helperDir);
  for (const c of cases) saw.set(c.id, await h.find(c.text));
}
if (!isMainThread) saw = workerData.saw;
// Every text gets a guard of its own, so the texts can be shared out: each worker takes every fifth one.
const SHARES = 5,
  mine = isMainThread ? [] : cases.filter((c, i) => i % SHARES === workerData.share);
function ours(roster, withDay, helped) {
  return new Map(
    mine.map((c) => {
      const m = createMasker(withDay ? { people: [...roster.people, ...list(c.day).people.map((p) => ({ ...p, today: true }))] } : roster),
        out = (helped && m.expect(new Map([[c.text, saw.get(c.id)]])), m.mask(c.text, {})),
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
const ARMS = {
  "PHI Guard, live list and today's schedule": () => ours(list(people), true),
  'PHI Guard, live list': () => ours(list(people)),
  "PHI Guard, this morning's list": () => ours(list(people.filter((p) => !p.isNew))),
  'PHI Guard, no list': () => ours(undefined),
};
if (helperDir) {
  ARMS["PHI Guard + helper, live list and today's schedule"] = () => ours(list(people), true, true);
  ARMS['PHI Guard + helper, live list'] = () => ours(list(people), false, true);
  ARMS['PHI Guard + helper, no list'] = () => ours(undefined, false, true);
}
if (!isMainThread) {
  parentPort.postMessage(Object.entries(ARMS).map(([n, run]) => [n, run()]));
  process.exit(0);
}
const tools = Object.fromEntries(Object.keys(ARMS).map((n) => [n, new Map()]));
await Promise.all(
  Array.from(
    { length: SHARES },
    (_, share) =>
      new Promise((done, fail) => {
        const w = new Worker(new URL(import.meta.url), { workerData: { args: process.argv.slice(2), saw, share } });
        w.on('message', (part) => {
          for (const [n, hits] of part) for (const [id, spans] of hits) tools[n].set(id, spans);
          done();
        });
        w.on('error', fail);
        w.on('exit', () => fail(new Error('a worker stopped early')));
      }),
  ),
);
// What the other tools hid, one line for each tool and text: {tool, id, spans}
if (others)
  for (const l of fs.readFileSync(others, 'utf8').trim().split('\n')) {
    const x = JSON.parse(l);
    (tools[x.tool] || (tools[x.tool] = new Map())).set(x.id, x.spans);
  }
for (const [n, hits] of Object.entries(tools)) if (hits.size !== cases.length) throw new Error(n + ' has ' + hits.size + ' texts, not ' + cases.length);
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
