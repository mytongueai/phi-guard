// The patient list: a spreadsheet export (.csv) or a .json file on this computer.
'use strict';
const fs = require('fs');

// A spreadsheet can be saved in several text formats. Read as the wrong one, a name with an accent would never match.
function decode(b) {
  const utf16 = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : b[1] === 0 ? 'utf-16le' : '';
  if (utf16) return new TextDecoder(utf16).decode(b);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(b);
  } catch (e) {
    return new TextDecoder('windows-1252').decode(b);
  }
}
// A quote mark that is never closed, or closed in the middle of a word, is an ordinary character. Taken as a real one it would swallow every row after it.
function parseCsv(text) {
  const t = text.replace(/^\uFEFF/, ''),
    heading = t.split('\n', 1)[0],
    between = heading.includes('\t') ? '\t' : heading.includes(',') ? ',' : ';',
    rows = [];
  let row = [],
    i = 0;
  const cellEnd = (from) => {
    while (from < t.length && t[from] !== between && t[from] !== '\n') from++;
    return from;
  };
  while (i < t.length) {
    let end = -1,
      cell = '';
    if (t[i] === '"') {
      let q = i + 1;
      while ((q = t.indexOf('"', q)) >= 0 && t[q + 1] === '"') q += 2;
      if (q > 0 && (q + 1 === t.length || t[q + 1] === between || /[\r\n]/.test(t[q + 1])) && t.slice(i, q).split('\n').length < 20) {
        end = cellEnd(q);
        cell = t.slice(i + 1, q).replaceAll('""', '"');
      }
    }
    if (end < 0) {
      end = cellEnd(i);
      cell = t.slice(i, end).replace(/\r$/, '');
    }
    row.push(cell);
    if (t[end] !== between) {
      if (row.some((x) => x.trim() !== '')) rows.push(row);
      row = [];
    }
    i = end + 1;
  }
  if (row.some((x) => x.trim() !== '')) rows.push(row);
  return rows;
}
// Headings as offices really write them: "LName", "Patient Last Name", "Phone (Mobile)", "Member #", "Pt DOB".
const NUMBER = '(?:id|#|no|num|number)';
const COLUMNS = [
  ['dob', /birth|dob|bdate/],
  ['ssn', /^ss[n#]?$|ssn|^soc(?:ial|sec)/],
  [
    'phones',
    /phone|mobile|^cell|^tel|fax|^(?:home|work|hm|wk|primary|other)?ph(?:#|no|num|number)?$|^(?:home|work|hm|wk)(?:#|no|num|number)?$|^contact(?:#|no|num|number)?$/,
  ],
  [
    'ids',
    new RegExp(
      `^(?:patients?|pt|pat)?(?:chart|mrn|member|subscriber|sub|policy|medicalrecord|medicaid|medicare|account|acct)${NUMBER}{0,2}$|^(?:patient|pt|pat|insurance|ins)${NUMBER}{1,2}$|^ids?$`,
    ),
  ],
  ['preferred', /^(?:pref(?:erred)?(?:name|firstname)?|nickname|goesby|alias)$/],
  ['maiden', /maiden|^(?:former|previous)(?:last)?name$/],
  ['last', /^(?:patients?|pt|pat|legal)?(?:last|lname|lastname|lastnm|surname|familyname)$/],
  ['first', /^(?:patients?|pt|pat|legal)?(?:first|fname|firstname|firstnm|givenname)$/],
  ['name', /^(?:patients?|pt|client|full)?name$|^(?:patient|client)$/],
];
const kindOf = (heading) => {
  const h = String(heading)
    .toLowerCase()
    .replace(/[^a-z0-9#]/g, '');
  return (COLUMNS.find(([, re]) => re.test(h)) || [])[0];
};
function person(kinds, cells) {
  const all = (k) => cells.flatMap((c, i) => (kinds[i] === k ? [].concat(c) : [])).filter((c) => typeof c === 'string' || typeof c === 'number').map((c) => String(c).trim()).filter(Boolean); // prettier-ignore
  return {
    first: all('first')[0],
    last: all('last')[0],
    name: kinds.includes('last') && kinds.includes('first') ? undefined : all('name')[0],
    preferred: all('preferred'),
    maiden: all('maiden'),
    dob: all('dob')[0],
    phones: all('phones'),
    ssn: all('ssn')[0],
    ids: all('ids'),
  };
}
function peopleFromCsv(text) {
  const [head = [], ...rows] = parseCsv(text),
    kinds = head.map(kindOf);
  if (!(kinds.includes('last') && kinds.includes('first')) && !kinds.includes('name'))
    throw new Error('it needs a column for the last name and one for the first name (or one called "Name")');
  return Object.assign(
    rows.map((r) => person(kinds, r)),
    { unused: kinds.filter((k) => !k).length },
  );
}
// Errors never carry anything from the file.
function readList(file, called = 'the patient list') {
  let text;
  try {
    text = decode(fs.readFileSync(file));
  } catch (e) {
    throw new Error(called + ' cannot be read: ' + file);
  }
  if (!/^\s*[[{]/.test(text)) {
    try {
      return peopleFromCsv(text);
    } catch (e) {
      throw new Error(called + ' could not be used: ' + e.message);
    }
  }
  try {
    const r = JSON.parse(text);
    const rows = Array.isArray(r) ? r : Object.values(r || {}).find(Array.isArray) || [];
    return rows.map((o) => (typeof o === 'string' ? { name: o } : person(Object.keys(o || {}).map(kindOf), Object.values(o || {}))));
  } catch (e) {
    throw new Error(called + ' could not be read as JSON (its contents are not shown)');
  }
}
// Looks at a file before every request and reads it again only when it changed. A copy that cannot be read is skipped: the last good one stays in use.
function watchFile(file, called) {
  const stamp = () => {
    try {
      const s = fs.statSync(file, { bigint: true });
      return s.mtimeNs + '|' + s.ctimeNs + '|' + s.size + '|' + s.ino;
    } catch (e) {
      return 'missing';
    }
  };
  let last = stamp();
  const w = { ok: true, rows: readList(file, called) };
  w.changed = () => {
    const now = stamp();
    if (now === last) return false;
    last = now;
    try {
      w.rows = readList(file, called);
      return (w.ok = true);
    } catch (e) {
      return (w.ok = false);
    }
  };
  return w;
}
// The patient list, and today's schedule if there is one. People on the schedule count as already named, so a first name alone is enough for them.
function watchList(file, todayFile) {
  const list = file && watchFile(file, 'the patient list'),
    today = todayFile && watchFile(todayFile, "today's schedule"),
    files = [list, today].filter(Boolean),
    all = () => ({ people: [...(list ? list.rows : []), ...(today ? today.rows.map((p) => ({ ...p, today: true })) : [])] });
  return {
    first: all(),
    listed: { people: list ? list.rows : [] },
    unused: (list && list.rows.unused) || 0,
    asked: !!list,
    fresh: () => (files.map((f) => f.changed()).some(Boolean) ? all() : null),
    get ok() {
      return files.every((f) => f.ok);
    },
  };
}
module.exports = { readList, watchList, peopleFromCsv };
