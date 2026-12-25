// Puts invented people into the test sentences. Same seed, same people, every time.
import fs from 'node:fs';
const HERE = new URL('.', import.meta.url).pathname;
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const KIND = {
  name: 'full name',
  name_lower: 'full name',
  name_upper: 'full name',
  last_first: 'full name',
  first: 'one name alone',
  last: 'one name alone',
  phone: 'phone',
  dob: 'birth date',
  ssn: 'Social Security number',
  member: 'member or chart number',
  chart: 'member or chart number',
};
export function office(seed, size = 3000) {
  const N = JSON.parse(fs.readFileSync(HERE + 'names.json', 'utf8')),
    r = rng(seed),
    int = (a, b) => a + Math.floor(r() * (b - a + 1)),
    of = (l) => l[Math.floor(r() * l.length)],
    p2 = (n) => String(n).padStart(2, '0'),
    seen = new Set(),
    people = [];
  while (people.length < size) {
    const first = of(N.first),
      last = of(N.last);
    if (seen.has(first + last)) continue;
    seen.add(first + last);
    const y = int(1938, 2018),
      m = int(1, 12),
      d = int(1, 28),
      a = int(201, 989),
      n = p2(int(0, 99)).padStart(4, '01').slice(0, 4),
      L = () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[int(0, 23)];
    people.push({
      first,
      last,
      dob: [y, m, d],
      phone: [String(a), '555', n],
      ssn: '9' + int(10, 99) + '-' + p2(int(1, 99)) + '-' + String(int(1, 9999)).padStart(4, '0'),
      member: L() + L() + L() + int(100000000, 999999999),
      chart: r() < 0.5 ? L() + L() + int(10000, 99999) : String(int(100000, 999999)),
      isNew: r() < 0.1,
    });
  }
  return people;
}
export const csv = (people) =>
  'LName,FName,Birthdate,WirelessPhone,SSN,MemberID,ChartNumber\n' +
  people
    .map((p) =>
      [p.last, p.first, p.dob.map((x, i) => (i ? String(x).padStart(2, '0') : x)).join('-'), p.phone.join(''), p.ssn, p.member, p.chart].join(','),
    )
    .join('\n') +
  '\n';
function value(slot, p) {
  const [y, m, d] = p.dob,
    p2 = (n) => String(n).padStart(2, '0'),
    [a, b, c] = p.phone;
  return {
    name: p.first + ' ' + p.last,
    name_lower: (p.first + ' ' + p.last).toLowerCase(),
    name_upper: (p.first + ' ' + p.last).toUpperCase(),
    last_first: p.last + ', ' + p.first,
    first: p.first,
    last: p.last,
    first_lower: p.first.toLowerCase(),
    first_upper: p.first.toUpperCase(),
    last_lower: p.last.toLowerCase(),
    phone_dash: a + '-' + b + '-' + c,
    phone_paren: '(' + a + ') ' + b + '-' + c,
    phone_dot: a + '.' + b + '.' + c,
    phone_plain: a + b + c,
    dob_slash: p2(m) + '/' + p2(d) + '/' + y,
    dob_iso: y + '-' + p2(m) + '-' + p2(d),
    dob_long: MONTHS[m - 1] + ' ' + d + ', ' + y,
    ssn: p.ssn,
    member: p.member,
    chart: p.chart,
  }[slot];
}
export function fill(templates, people, seed, copies) {
  const r = rng(seed),
    out = [];
  for (let c = 0; c < copies; c++)
    for (const t of templates) {
      const who = {},
        spans = [],
        keep = [];
      let text = '',
        at = 0;
      for (const x of t.text.matchAll(/\{([a-z_]+)(\d)\}|<<(.*?)>>/gs)) {
        text += t.text.slice(at, x.index);
        at = x.index + x[0].length;
        const a = text.length;
        if (x[3] !== undefined) {
          text += x[3];
          keep.push([a, text.length]);
          continue;
        }
        const p = who[x[2]] || (who[x[2]] = people[Math.floor(r() * people.length)]);
        text += value(x[1], p);
        spans.push({ a, b: text.length, kind: KIND[x[1]] || KIND[x[1].split('_')[0]], isNew: p.isNew });
      }
      out.push({ id: t.id + '-' + c, style: t.style, text: text + t.text.slice(at), spans, keep, who: Object.values(who) });
    }
  return out;
}
