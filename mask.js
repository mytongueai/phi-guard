// The part that reads text and swaps patient details for stand-ins. No network, no files, no dependencies: it also runs inside try-it.html.
// It swaps a narrow set of details: people on the patient list, phone numbers, Social Security numbers, a birth date next to a birth word, a member or chart number next to its word.
// A value swapped once is swapped wherever it turns up again. A name that is not on the patient list is not caught here. The stand-in table lives in memory only.
'use strict';
const TOKEN_SRC = '\\[\\[(?:Patient|Person|phone|ssn|date|id|text)-\\d+(?:\\.\\d+)?\\]\\]';
const TOKEN_G = new RegExp(TOKEN_SRC, 'g');

// Text here is often JSON inside a string, where a line break is the two characters \n, or terminal output with colour codes (ESC[32m). Those letters are not part of the word that follows.
const AFTER_ESC = '(?<=\\\\[nrt]|\\\\u[0-9a-fA-F]{4}|\\[\\d[\\d;]{0,12}m|(?:\u001b|\\\\u001[bB])\\[m)';
const NUM_L = '(?:(?<![\\dA-Za-z])(?<!\\d[-_.])|' + AFTER_ESC + ')',
  NUM_R = '(?![A-WYZa-wyz0-9]|-\\d)'; // x may start an extension
const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|ene|abr|ago|dic)[a-z]{0,7}\\.?';
const DATE =
  '(?:(?:19|20)\\d{6}|\\d{1,2}[\\/.-]\\d{1,2}[\\/.-]\\d{2,4}|\\d{4}-\\d{2}-\\d{2}|' +
  MONTH +
  '\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}|\\d{1,2}-' +
  MONTH +
  '-\\d{2,4}|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:de\\s+)?[a-z]{3,10}\\.?,?\\s+(?:de\\s+)?\\d{4})';
const ID_WORD = '(?:(?<!re)member|subscriber|policy|chart|patient|insurance|medical[\\s_]record|mrn|n[uú]mero de (?:miembro|p[oó]liza|expediente))';
const RULES = [
  ['SSN', 'ssn', new RegExp(NUM_L + '\\d{3}-\\d{2}-\\d{4}' + '(?![A-Za-z0-9]|-\\d)', 'g')],
  [
    'SSN',
    'ssn',
    /(?<=(?:\bssn?|social[\s_]?security)(?:[\s_]*(?:no\.?|number|num\.?|#))?(?:\sis)?[^A-Za-z0-9\n]{1,6})\d{3}[ .\/\u2010-\u2015-]?\d{2}[ .\/\u2010-\u2015-]?\d{4}(?![\w-])/gi,
  ],
  ['PHONE', 'phone', new RegExp(NUM_L + '(?:\\+?1[\\s.-]?)?(?:\\(\\d{3}\\)\\s?|\\d{3}[\\s.-])\\d{3}[\\s.-]\\d{4}' + NUM_R, 'g')],
  [
    'DATE',
    'date',
    new RegExp(
      '(?<=(?:dob|d\\.o\\.b\\.?|date[\\s_]?of[\\s_]?birth|birth[\\s_]?date|birthday|\\bborn(?: on)?|fecha[\\s_]de[\\s_]nacimiento|nacimiento|\\bnacid[oa](?: el)?|n[ée]e? le)(?:\\s(?:is|was|es))?[\\W_]{0,6})' +
        DATE +
        '(?!\\d)',
      'gi',
    ),
  ],
  [
    'ID',
    'id',
    new RegExp(
      '(?<=' +
        ID_WORD +
        '(?:[\\s_]*(?:id|no\\.?|number|num\\.?|#))?(?:\\s(?:is|es))?[^A-Za-z0-9\\n]{1,6})(?=[A-Z0-9-]{0,19}\\d)(?!\\d{4}-\\d{2}(?:-\\d{2})?(?![\\w-]))[A-Z0-9][A-Z0-9-]{4,19}(?![\\w-])',
      'gi',
    ),
  ],
  [
    'ID',
    'id',
    new RegExp('(?<=(?:(?<![A-Za-z0-9])|' + AFTER_ESC + ')' + ID_WORD + ')(?!\\d{4}-\\d{2}(?:-\\d{2})?(?![\\w-]))\\d[A-Z0-9-]{4,19}(?![\\w-])', 'gi'),
  ],
  [
    'ID',
    'id',
    new RegExp('(?<=(?:' + ID_WORD + '[\\s_]*(?:id|no\\.?|number|num\\.?|#)|mrn)(?:\\s(?:is|es))?[^A-Za-z0-9\\n]{1,6})\\d{4}(?![\\w-])', 'gi'),
  ],
];
// A picture or a file written as text: a data address, or a very long run with no break in it. It is never opened.
const BLOB = /data:[\w.+-]{1,60}\/[\w.+-]{1,80}(?:;[\w=-]{1,60})*;base64,[A-Za-z0-9+\/=_-]*|(?<![A-Za-z0-9+\/])[A-Za-z0-9+\/]{200,}={0,2}/g;
const blank = (s) => (s.length > 200 ? s.replace(BLOB, (x) => (isPath(x) ? x : ' '.repeat(x.length))) : s); // pictures and keys, blanked out
const isPath = (s) => !s.startsWith('data:') && s.length < 5000 && s.split('/').length > s.length / 25; // a long folder path is not a picture
// In a tool call the word is the field name and the value stands alone.
const DATE_KEY = /dob$|date[\s_]?of[\s_]?birth|birth[\s_]?(?:date|day)/i,
  DATE_ALL = new RegExp('^' + DATE + '$', 'i');
const SSN_KEY = /ssn$|social[\s_]?security/i,
  SSN_ALL = /^\d{3}[ .\/-]?\d{2}[ .\/-]?\d{4}$/;
const ID_KEY = /member|subscriber|policy|chart|patient|insurance|medical[\s_]?record|mrn/i,
  ID_ALL = /^(?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{4,19}$/i;

// Letters, digits and accents; or something to step over, so the word after it is found: an escaped line break, a colour code, a web space or apostrophe.
const WORD =
  /\\[nrt]|%20|&#0?39;|\[\d[\d;]{0,12}m|(?:\u001b|\\u001[bB])\[[\d;]{0,12}m|((?:[\p{L}\p{N}\p{M}]|\\u(?!001[bB])[0-9a-fA-F]{4}){1,1000})/gu;
const PLAIN_LETTER = { ø: 'o', ł: 'l', đ: 'd', ð: 'd', ß: 'ss', æ: 'ae', œ: 'oe', ı: 'i' };
// A word in its plain form: small letters, no accents. The list and the text are both compared this way.
const plain = (w) =>
  /^[\x20-\x7e]*$/.test(w)
    ? w.toLowerCase()
    : w
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[øłđðßæœı]/g, (c) => PLAIN_LETTER[c]);
// The words of a text: where each starts and ends, its plain form, and whether it starts with a capital. O'Brannigan is two words, xray2024 is two words.
function readWords(text) {
  const out = [];
  const add = (at, end, word, inside) =>
    out.push({ at, end, inside, w: plain(word), up: word[0] !== word[0].toLowerCase() || word[0] === word[0].toUpperCase() });
  for (const x of text.matchAll(WORD)) {
    if (!x[1]) continue;
    if (!x[1].includes('\\')) {
      if (!/\d/.test(x[1]) || /^\d+$/.test(x[1])) add(x.index, x.index + x[1].length, x[1]);
      else for (const y of x[1].matchAll(/\d+|\D+/g)) add(x.index + y.index, x.index + y.index + y[0].length, y[0], y.index > 0);
      continue;
    }
    // An escape such as \u201c stands for a quote mark and ends a word; \u00e9 stands for a letter and belongs to one.
    let from = -1,
      w = '',
      i = 0;
    for (const y of x[1].matchAll(/\\u([0-9a-fA-F]{4})|[^\\]/gu)) {
      const c = y[1] ? String.fromCharCode(parseInt(y[1], 16)) : y[0];
      if (/[\p{L}\p{N}\p{M}]/u.test(c)) {
        if (from < 0) from = y.index;
        w += c;
      } else if (from >= 0) {
        add(x.index + from, x.index + y.index, w);
        from = -1;
        w = '';
      }
      i = y.index + y[0].length;
    }
    if (from >= 0) add(x.index + from, x.index + i, w);
  }
  return out;
}
const firstWord = (s) => {
  const x = s.match(/[\p{L}\p{N}]+/u);
  return x ? { w: x[0], lead: x.index } : null;
};

// What may stand between two words of one name. Nothing else, and never far.
const GAP = /^(?:\s|\\[nrt]|\\u(?:00[aA]0|0020|000[9aAdD]|201[89]|0027)|%20|&#0?39;|&apos;|\\?['’‘`´]|[-._+])+$/,
  COMMA = /^(?:\s|\\[nrt])*,(?:\s|\\[nrt]|\\u(?:00[aA]0|0020|000[9aAdD]))*$/,
  SPACES = /^(?:\s|\\[nrt]|\\u(?:00[aA]0|0020|000[9aAdD]))+$/,
  LINE = /[\n\r]|\\[nr]|\\u000[aAdD]/,
  ROW = /[{}]|\)\s*,\s*\(/, // the end of one record and the start of the next
  CREDENTIAL = /^(?:dds|dmd|md|phd|esq|rn|rdh|np|pa|do|cpa|v|vi)$/,
  FAR = 60;
const TITLE = /^(?:jr|sr|ii|iii|iv|mr|mrs|ms|miss|dr)$/,
  PARTICLE = /^(?:de|del|della|der|den|di|da|dos|du|la|las|le|los|van|von|ter|ten|st|saint|san|santa|mc|mac|al|el|bin|ben|abu|y|e)$/,
  STAND_FOR_NOBODY = /^(?:new|test|patient|unknown|emergency|walk|in|block|office|do|not|use|lab|case)$/; // "New Patient", "Test Patient"
const words = (s) => readWords(String(s || '')).map((x) => x.w);
// The parts a written name may be shortened to: "Mary Jo" to Mary, "Garcia Lopez" to Garcia or Lopez, "de la Cruz" to Cruz.
const small = (w) => w.length < 3 || PARTICLE.test(w);
const shorter = (parts, ends) => [
  parts,
  ...(parts.length > 1 && !/^(?:st|saint)$/.test(parts[0]) ? ends.filter((w) => !small(w)).map((w) => [w]) : []),
];
// Other ways to space a last name: OBrannigan, Delacruz, Mc Allister, Saint Claire.
function respaced(l) {
  const out = [];
  if (l.length > 1 && small(l[0])) out.push([l.join('')]);
  if (l[0] === 'st' || l[0] === 'saint') out.push([l[0] === 'st' ? 'saint' : 'st', ...l.slice(1)]);
  const mc = l.length === 1 && l[0].match(/^(ma?c)(\p{L}{4,})$/u);
  if (mc) out.push([mc[1], mc[2]]);
  return out;
}
// One row of the list: first and last column, or one column with "First Last" or "Last, First". Returns null when it holds no first and last name.
function readName(p) {
  const nick = [].concat(p.preferred || []).map(String),
    maiden = [].concat(p.maiden || []).map(String),
    clean = (s, more = nick) => String(s || '').replace(/\(([^)]*)\)|"([^"]*)"/g, (m, a, b) => (more.push(a || b), ' '));
  let first = clean(p.first),
    last = clean(p.last, maiden),
    middle = [];
  const whole = clean(p.name).trim();
  if (whole) {
    const c = whole.match(/^([^,]+),\s*([^,]+)/),
      after = c && plain(c[2].trim().replace(/\./g, ''));
    if (c && !TITLE.test(after) && !(CREDENTIAL.test(after) && /\s/.test(c[1].trim()))) [last, first] = [c[1], c[2]];
    else {
      const w = (c ? c[1] : whole).split(/\s+/).filter((x) => words(x).length && !TITLE.test(words(x).join('')));
      first = w[0];
      last = w.slice(1).join(' ');
      if (w.length > 2) middle = w.slice(0, -1);
    }
  }
  const strip = (s) => {
    const w = words(s);
    while (w.length > 1 && (w[w.length - 1].length === 1 || TITLE.test(w[w.length - 1]))) w.pop(); // Theo J, Vantrell Jr
    return w;
  };
  const f = strip(first),
    l = strip(last);
  if (!f.length || !l.length || [...f, ...l].every((w) => STAND_FOR_NOBODY.test(w))) return null;
  const firsts = shorter(f, [f[0]]);
  if (f.length > 1 && f[f.length - 1].length > 1) firsts.push([f[f.length - 1]]); // Thi Mai, who goes by Mai
  if (middle.length) firsts.push(words(middle.join(' ')));
  const lasts = [...shorter(l, [l[l.length - 1], l[0]]), ...respaced(l), ...maiden.map(strip).filter((m) => m.length)],
    nicks = nick.map(strip).map((n) => (n.length > l.length && n.slice(-l.length).join(' ') === l.join(' ') ? n.slice(0, -l.length) : n));
  // With one column and no comma, the word after the first name may be a middle name. It counts beside the first name, not alone.
  return { first: f, last: l, firsts, lasts, nicks: nicks.filter((n) => n.length), middle: middle.length ? l[0] : '' };
}

// The patient list: { people: [...] } or a bare array. `before`: people already known. A new list only ever adds to them.
function readRoster(roster, before) {
  const rows = Array.isArray(roster) ? roster : roster && Array.isArray(roster.people) ? roster.people : [],
    people = new Map((before || []).map((p) => [p.key, p])),
    values = [];
  let skipped = 0;
  for (const row of rows) {
    const r = row && typeof row === 'object' ? row : {},
      n = readName(r);
    if (n) {
      const key = n.first.join(' ') + '|' + n.last.join(' '),
        old = people.get(key);
      if (old) for (const k of ['nicks', 'lasts']) old[k].push(...n[k].filter((x) => !old[k].some((y) => y.join(' ') === x.join(' '))));
      else people.set(key, { key, name: [r.first, r.last].filter(Boolean).join(' ') || String(r.name), seen: 0, ...n });
      if (r.today) people.get(key).today = true;
    } else skipped++;
    for (const id of [].concat(r.ids || [], r.ssn || []).map(String)) {
      if (digitsOf(id).length === 9 && (/^\d{3}-\d{2}-\d{4}$/.test(id) || r.ssn === id)) values.push(['SSN', 'ssn', id]);
      else if (/\d/.test(id) && id.length >= (/^\d+$/.test(id) ? 6 : 5)) values.push(['ID', 'id', id]); // a short bare number is too ordinary to look for on its own
    }
    for (const ph of [].concat(r.phones || []).map(String)) {
      const whole = ph.match(ANY_PHONE);
      for (const x of whole || (digitsOf(ph).length >= 7 ? [ph] : [])) values.push(['PHONE', 'phone', x]);
    }
    if (r.dob && readDates(r.dob).length) values.push(['DATE', 'date', String(r.dob)]);
  }
  // Every way a full name may be written, each with the one person it stands for. A person's own name goes before anybody's short form or nickname.
  const list = [...people.values()],
    full = new Map(),
    turned = new Map(),
    longest = new Map(),
    pairs = new Map(),
    lastWords = new Set();
  const enter = (p, f, l) => {
    const a = [...f, ...l],
      b = [...l, ...f];
    if (!full.has(a.join(' '))) full.set(a.join(' '), p);
    if (!turned.has(b.join(' '))) turned.set(b.join(' '), { p, cut: l.length });
    for (const x of [a, b]) longest.set(x[0], Math.max(longest.get(x[0]) || 0, x.length));
  };
  for (const p of list) enter(p, p.first, p.last);
  for (const p of list) {
    for (const l of p.lasts) {
      lastWords.add(l[0]);
      for (const f of [...p.firsts, ...p.nicks]) {
        enter(p, f, l);
        push(pairs, l[0] + ' ' + f[0], { p, l, f });
      }
    }
  }
  return { list, full, turned, longest, pairs, lastWords, values, skipped };
}
const push = (map, k, v) => {
  const l = map.get(k);
  if (l) l.push(v);
  else map.set(k, [v]);
};
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// The days a written date may stand for, as year-month-day. 1/15/75 may be 1975 or 2075; 15.01.1975 has only one reading.
// Years before 1901 are how practice software writes "no date".
const MONTH_WORD = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}\\.?';
const ANY_DATE = new RegExp(
  '(?<!\\d)(?:\\d{4}([-/.])\\d{1,2}\\1\\d{1,2}|\\d{1,2}([-/.])\\d{1,2}\\2(?:\\d{4}|\\d{2})|\\d{8}|' +
    '(?<![a-z])' +
    MONTH_WORD +
    '[\\s-]{1,3}\\d{1,2}(?:st|nd|rd|th)?,?[\\s-]{1,3}(?:\\d{4}|\\d{2})|' +
    '\\d{1,2}(?:st|nd|rd|th)?[\\s-]{1,3}(?:of )?' +
    MONTH_WORD +
    ',?[\\s-]{1,3}(?:\\d{4}|\\d{2}))(?!\\d)',
  'gi',
);
function readDates(v) {
  const s = (String(v || '').match(ANY_DATE) || [''])[0],
    n = s.match(/\d+/g) || [],
    word = s.match(/[a-z]{3}(?=[a-z]*\.?[\s,-])/i),
    month = word && MONTHS.findIndex((m) => m.slice(0, 3).toLowerCase() === word[0].toLowerCase()) + 1,
    found = [];
  const add = (y, m, d) => {
    for (const year of y.length === 2 ? ['19' + y, '20' + y] : [y])
      if (+year > 1900 && +m > 0 && +m < 13 && +d > 0 && +d < 32) found.push([+year, +m, +d].join('-'));
  };
  if (/^\d{8}$/.test(s)) {
    add(s.slice(0, 4), s.slice(4, 6), s.slice(6));
    add(s.slice(4), s.slice(0, 2), s.slice(2, 4));
  } else if (month) add(n[1] || '', month, n[0]);
  else if (n.length === 3 && !(s.includes('.') && n[0].length < 4 && n[2].length === 2)) {
    // 24.3.51 is a version number
    if (n[0].length === 4) add(n[0], n[1], n[2]);
    else {
      add(n[2], n[0], n[1]);
      if (+n[0] > 12) add(n[2], n[1], n[0]);
    }
  }
  return found;
}

// Everyday words that are also names. Alone they are never taken for a patient; next to the other half of the name they are.
const EVERYDAY = new Set(
  `will may mark grace hope bill rose joy faith art drew chase grant frank gene jack pat rich rob skip sterling dawn eve summer autumn april june august
  christian crystal amber ruby pearl ivy lily daisy violet olive iris case chance dale dean earl earnest guy hunter major miles mason carter taylor tyler
  parker porter page piper reed robin sunny sandy sky star angel destiny harmony melody carol sue ray roman jordan charity mercy patience prudence trinity
  good best love young long short small little strong sharp wise moody savage noble friend church temple hall house wood woods stone rock hill hills field
  fields brook brooks rivers lake pond waters bush branch forest marsh glass gold silver cook baker butler farmer fisher gardener king knight pope bishop
  abbott price sales cash bond banks bank crown root bridge gum tooth nerve plate post park parks street lane day days week weeks month winter spring snow
  frost rain storm wolf fox bear bird lamb bull swan crane drake finch black white brown green gray grey blue read ready bell ball bean berry rice salmon
  pike power powers self sweet swift true walker rider driver mills miller potter sawyer shepherd singer spencer turner weaver north south east west new old
  more moss nice child children head hand hands foot legs beard bone burns cross check dental doctor nurse patient office order plan note call test`.split(
    /\s+/,
  ),
);
// Names that are common words in small letters too ("the annual max"). For somebody on today's schedule every other name is hidden in small letters as well.
const SMALL = new Set(
  `the her see sen say real quick sun son song gay few fair free fine current just min max merge marine sack story stout sweat wing wine wooden worthy
  utter hurt hook horn horner hose hail hair haven hazard ham gall fuller full elder early era due dow deck clay class cherry champagne
  chew cannon cane camp cable busy buster burrow buck bunch brand brandy brow booker bloom bland blank blaze beam battle barn bark baron arrow almond
  curry cotton coward cruse crook crowder delay deer dial dove dowdy draw fang fern flower ford fountain garland gentry ginger golden grill hatch hazel
  ivory jade jolly jumper key kitchen lance lead leach lock mantle marrow minor minnie misty nation nickel nick nickle nix pack
  pagan pan partridge patty pat peak peck penny pierce pillow pitcher place plumb plummer prim prime priest pry rector rook rock rocky rose rue
  rusty dusty shy sierra smart spell spence spring stamper stern stocker stoker stoner strain strait sage tan trout usher
  valentine viola violet warden ward weed wheeler yard yang yes zip chip cliff clip lane ring tab bond
  link ling long lent leger hunt hood hale halter painter parish peel pick pool post fay gem`.split(/\s+/),
);
// On the everyday list because of a town, a trade or a brand, but in small letters nearly always a person.
const PERSON = new Set('taylor tyler jordan carter parker spencer jack miller turner mason carol abbott dean'.split(' '));
// Words, but rare ones in office notes. For somebody on today's schedule these are hidden in small letters too.
const RARE = new Set(
  `joy brandy amber ruby ivy lily daisy iris olive violet viola autumn dawn eve faith destiny harmony melody angel trinity prudence piper robin reed sky
  sterling hazel ginger misty sierra fern garland gentry hunter savage moody bishop pope knight shepherd potter sawyer weaver fisher farmer butler baker
  gardener fox wolf swan crane drake finch lamb pike marsh forest frost valentine jolly earnest christian crystal pearl sandy sunny snow lakes rivers
  minnie rusty dusty rocky lance pierce fowler rook rector usher stocker stoker stoner partridge garden fountain mantle
  gene drew frank penny patty grace dean jack skip buddy taylor jordan parker carter mason buster spencer
  yang wheeler cotton cruse champagne parks wood bird worthy noble friend brooks lake deer ham booker trout leger elder pagan stamper pitcher singer
  plummer hunt lent brow horn crowder peck pry gall sun fay haven baron leach coward pond weed fuller ling dow burrow clay cooper cook mason turner carpenter`.split(/\s+/),
);
// More last names that are ordinary words in an office. Used only for people who are not on today's schedule.
const OFFICE_WORD = new Set(
  `don carrier box counts count cope hooks english virgin bills flowers shorter short major best better goods goodbye friend friends friday sunday
  monday march dollar price prices sales sale selling sells store stores street road bridge bridges brace braces implant tooth filling root canal
  cap caps pain numb swab post posts pin pins screw file files filer form forms sheet page pages book books letter letters card cards stamp mail
  male sheets print paper copy desk chair table light lights lamp door window wall walls floor house home homes room rooms field fields hall yard
  garden gardens park parks farm land lands hill hills mountain valley river rivers creek wells spring springs ocean beach bay island water waters
  fire ice snow wind winds cloud clouds sky star stars moon day days week weeks month night knight noon early late later soon past present future
  time times hour minute second seconds third fourth first last next left right center middle high low lower upper higher large small little big
  great grand good fine sharp blunt dull clean clear dry wet hot cold warm cool hard soft smooth rough round square flat long wide narrow deep heavy
  dark bright fair just true false real even odd single double pair couple half whole part parts piece side sides top bottom front back ends end
  start stop pass fail win loss lose lost find found keep held hold catch throw push pull lift drop carry bring take give given gave get got send
  sent spend save saver pay payer paid cost charge credit debt loan rent lease buy bond stock share trust worth value case cases law laws court
  judge justice pope king queen prince duke lord earl baron bishop priest monk nun dean cook baker butler driver farmer fisher fowler gardener
  hunter mason miller painter plumber porter potter sheriff shepherd singer turner walker weaver wheeler worker player speaker reader writer teacher
  student children child young youngs old elder senior junior man men woman bride love lovely loving joy happy glad moody savage wise smart swift
  quick slow rapid strong weak power powers might may will can could would should need needs want wants wish hope hopes dream dreams think thought
  know known knows say says said tell told ask talk speak word words note notes text call calls ring bell bells horn drum song music dance danced
  game games ball balls bat bats net goal coach team club band crew camp church temple school college class apple berry cherry plum lemon olive
  grape rice corn wheat bean beans pepper salt sugar honey butter milk coffee tea wine beer lunch dinner supper bread cake cotton wool silk leather
  lace button buttons shirt coat boot boots shoe hat glove gloves mask masks gown gauze rubber metal gold silver iron steel copper brass stone
  stones rock rocks sand clay wood woods timber branch leaf seed flower rose lily fern moss reed grass hay straw oak ash elm pine birch maple bird
  birds hawk eagle crow dove robin swan crane drake goose finch fox wolf bear deer hart buck doe lamb bull steer horse mare colt pony fish bass pike
  trout salmon seal shell pearl amber ruby jade crystal diamond gem jewel fee fees code codes plan plans order orders claim claims appeal appeals
  denial member members group groups policy policies date dates name names number numbers list lists line lines key keys lock locks link links test
  tests exam dose drug drugs shot shots nurse doctor patient care cure heal healed health healthy sick ill bone gum gums jaw lip lips tongue cheek
  main state states server servers client payment payments null void settle settled means mean balance balances billing bill review reviews kind kinds
  label labels index source sources guard guards mock mocks crown crowns molar molars sealant sealants host hosts port ports branch branches build
  builds commit commits merge push release version default value values type types class function method object array string number table column row
  rows field record records report reports result results error errors warning trace debug patch hook hooks tree root node path paths token tokens
  key block blocks chain stack queue batch job jobs task tasks agent agents model models prompt prompts input output script command shell core base
  frame frames layer layers panel window view views screen display render style theme layout grid border margin header footer title text image images
  icon icons font fonts color pixel canvas brush draw ink filter filters mask match matches split join group sort search query filter limit offset
  range scale size length width height weight depth level levels grade rate rates ratio count total sum average sample samples signal noise pattern
  patterns format formats standard common normal special general major minor public private local global remote native direct active passive open
  closed ready done fixed broken missing empty full copy move moves remove replace reset restore return returns repeat loop cycle phase step steps
  stage stages process progress product products project projects program programs service services system systems network cable plug switch power
  battery engine motor gear wheel brake track tracks trail train plane ship boat harbor port bridge tunnel tower castle hall manor abbey chapel
  close market markets bank banks fund funds trade trader broker dealer agent merchant banker chamber chambers council senate union league guild
  crew guest guests host hostess visitor partner partners leader leaders chief captain major colonel sergeant marshal ranger scout archer cutter
  cooper glover chandler sawyer spicer tanner dyer thatcher tiller carver joiner glazier plan planner drafts draft outline summary detail details
  topic topics theme story stories chapter verse page volume edition issue issues ticket tickets status alert alerts notice advice answer answers
  question questions reason reasons cause causes effect effects impact benefit benefits coverage carriers copay deductible allowance waiver premium
  approval approvals referral referrals visit visits recall recalls waiting canceled cancelled confirm confirmed schedule schedules slot slots
  chin nose eye eyes ear ears hand hands arm arms leg legs foot feet neck head heart blood brown green black white gray grey blue read`.split(/\s+/),
);
const ordinary = (w) => !PERSON.has(w) && (OFFICE_WORD.has(w) || EVERYDAY.has(w) || SMALL.has(w) || RARE.has(w) || FUNCTION_WORD.test(w) || TWO.test(w));
// An everyday name in small letters ("will", "may", "bill") means the patient when the words around it speak of a person.
const ORDINARY_BEFORE = /^(?:the|a|an|this|that|these|those|his|her|their|my|our|your|no|any|each|every|of|by|per|new|old|last|we|you|i|it|he|she|they|who|which|what|please|to|not|never|also|always|then|there|one|two|big|small|first|next|same|full|total)$/;
const PERSON_BEFORE = /^(?:ask|tell|remind|thank|hi|hey|hello|dear|told|asked|called|texted|emailed|saw|named|meet|remember)$/;
const MR_OR_MS = /^(?:mr|mrs|ms|miss|mx)$/;
const MAYBE_BEFORE = /^(?:call|text|email|patient|pt|mom|dad|mother|father|son|daughter|wife|husband|brother|sister|for|from|with|gave|have|had|let|its|like)$/; // "text will about it", but "text will follow"
// Everyday words that are first names. The rest ("cash", "crown", "current") are only ever surnames, and need more to go on.
const FIRST = /^(?:ma|will|may|mark|bill|grace|joy|hope|frank|drew|patty|pat|penny|gene|dean|rob|sue|art|guy|ray|don|jack|chase|grant|april|june|august|max|rose|skip|buck|buddy|rich|chuck|wade|miles|page|jade|taylor|jordan|parker|carter|mason|cole|clay|dale|glen|heath|ward|earl|duke|king|major|dot|bea|kay|fay|ally|carol|sandy|winter|summer)$/;
// The same words when they are not a name: "grace period", "drew blood", "cotton roll".
const NOT_A_NAME = /^(?:grace period|drew (?:blood|a|an|the|it|up|out|labs|attention)|frank (?:discussion|talk|conversation|pus|exposure|bleeding|caries|decay)|gene (?:therapy|test|testing|panel)|cotton (?:rolls?|pellets?|swabs?|balls?|tips?|pliers|forceps)|(?:wood|parks|lake|bird|horn|sun|weed|clay|garden|forest) (?:sticks?|points?|wedges?|and|or|exposure|damage|use|street|st|ave|dr)|skip (?:the|this|that|it|to|a|lunch|if)|cook (?:the|it|dinner)|hunt (?:for|down)|pry (?:it|the|open)|penny (?:for|wise)|jack (?:of|up))\b/;
const NAME_FIELD = /(?:name|patient|pt|guarantor|subscriber|insured|contact|first|last|surname|filed_under|filed under|member)["'\u2019]?\s*(?:=|:|=>|==)\s*\\?["']?$/i;
const SMALL_PART = /^(?:de|la|del|los|las|van|der|den|von|di|da|dos|das|du|el|al|bin|ibn|ter|ten)$/; // the small words inside a name
const FUNCTION_WORD = /^(?:her|him|his|he|she|they|them|you|me|us|we|it|my|our|your|the|an?|that|this|who|what|when|so|do|go|see|say|just|few)$/;
const PERSON_AFTER = /^(?:called|calls|wants|wanted|needs|needed|says|said|asked|asks|owes|cancelled|canceled|arrived|missed|texted|emailed|signed|thinks|hates|likes|cant|wont|didnt|doesnt|would|wouldnt|rescheduled|tolerated|presented|presents|reports|reported|states|stated|declined|refused|agreed|signs|can|cannot|pays|prefers|gonna|aware|asking)$/;
const MAYBE_AFTER = /^(?:is|was|has|had|came|comes|paid|left|got|gets|isnt|wasnt|hasnt)$/;
const MODAL = /^(?:will|may)$/;
const AFTER_MODAL = /^(?:to|about|at|re|and|or|his|her|that|if|when|back|for|on|in|we|i|you|he|she|they|the|a|today|tomorrow|tonight|again|asap|now|pls|please|thx|thanks|before|after|with|from|resubmit|pull|sign|come|bring)$/;
const A_BILL = /^['\u2019]?s?\s+(?:(?:is|was|has|had|been|got|not|never|already|still|now|just)\s+){0,3}(?:due|sent|paid(?!\s+(?:his|her|their|the|my))|unpaid|from|for|wrong|high|too|ready|overdue|past|mailed|submitted|processed|denied|total|amount|of|to|by|went|goes)\b/;
const MONTH_LIST = /(?:january|february|march|april|may|june|july|august|september|october|november|december)/;
const NEXT_TO_MONTH = new RegExp('^\\s*,\\s*' + MONTH_LIST.source + '\\b'),
  AFTER_MONTH = new RegExp('\\b' + MONTH_LIST.source + '\\s*,\\s*$');
const SQL = /\b(?:select|insert|update|group by|order by)\b[^\n;]*$/i;
const PERSON_LINE = /(?:^|[\n\r"'`>|:;,(\u2013\u2014~]|\\[nrt])[ \t]*$/;
const PERSON_LINE_END = /^[ \t]*(?:$|[\n\r"'`<|;,)?!.\u2013\u2014]|\\[nrt])/;
const CLAUSE = /^(?:if|when|because|since|but|so|and|after|before|until|while|today|now|say|says|think|hope|sorry|ok|did|does|is|was|can|could)$/;
function speaksOfAPerson(text, ws, k, end, rare) {
  const w = ws[k].w,
    at = ws[k].at,
    first = rare || FIRST.test(w);
  // An "x" marks text that goes on, so a long run of spaces is not taken for the start or the end of a line.
  const before = (at > 12 ? 'x' : '') + text.slice(Math.max(0, at - 12), at),
    after = text.slice(end, end + 12) + (end + 12 < text.length ? 'x' : '');
  // The word before, unless a sentence ended there. "Mr. Cash" is one sentence.
  const gap = ws[k - 1] ? text.slice(ws[k - 1].end, at) : '',
    b = gap === ' ' || (/^\. ?$/.test(gap) && MR_OR_MS.test(ws[k - 1].w)) ? ws[k - 1].w : '',
    a = ws[k + 1] && text.slice(end, ws[k + 1].at) === ' ' ? ws[k + 1].w : '';
  if (b && MR_OR_MS.test(b)) return true;
  if (FUNCTION_WORD.test(w)) return false;
  if (ws[k + 1] && /^[ \t]+$/.test(text.slice(end, ws[k + 1].at)) && NOT_A_NAME.test(w + ' ' + ws[k + 1].w)) return false;
  if (NAME_FIELD.test(text.slice(Math.max(0, at - 30), at)) && /^\s*(?:\\?["']|[,;)|}\n\r]|$)/.test(text.slice(end, end + 3))) return true;
  if (w === 'bill' && A_BILL.test(text.slice(end, end + 60))) return false;
  if (b === 'like' && /\bsounds like $/.test(text.slice(Math.max(0, at - 14), at))) return true;
  if (/^['\u2019]s\b/.test(after)) return first || !b || !ORDINARY_BEFORE.test(b);
  if (b === 'for' && /\bask(?:ed|ing)? for $/.test(text.slice(Math.max(0, at - 11), at))) return true;
  if (b && PERSON_BEFORE.test(b)) return true;
  if (b && !first && /^(?:call|text|email|for|under|from)$/.test(b) && a && /^(?:in|at|about|back|asking|re|today|tomorrow|tonight|asap)$/.test(a)) return true;
  if (b && first && MAYBE_BEFORE.test(b)) {
    if (w === 'may' && /^(?:for|from|have|had|its|like|with)$/.test(b)) return !!a && /^(?:resubmit|pull|call|come|sign|bring)$/.test(a);
    return !MODAL.test(w) || !a || AFTER_MODAL.test(a) || PERSON_AFTER.test(a) || MAYBE_AFTER.test(a);
  }
  // alone in a field, on a line or between commas
  if (first && PERSON_LINE.test(before) && PERSON_LINE_END.test(after))
    return !/^["']\s*:/.test(after) && !SQL.test(text.slice(Math.max(0, at - 200), at)) && !(MONTH_LIST.test(w) && (NEXT_TO_MONTH.test(text.slice(end, end + 16)) || AFTER_MONTH.test(text.slice(Math.max(0, at - 16), at))));
  if (a && (PERSON_AFTER.test(a) || (first && MAYBE_AFTER.test(a))) && (!b || CLAUSE.test(b))) return true;
  if (b && ORDINARY_BEFORE.test(b)) return false;
  if (rare) return true;
  return first && b === 'is' && /^[ \t]*(?:$|[\n\r.!?,])/.test(after); // "next in line is joy"
}
const TOLL_FREE = /^1?8(?:00|33|44|55|66|77|88)/; // a company, not a patient, unless it is on the list
const NOT_PLURAL = /^(?:this|his|its|was|has|is|as|us|yes|does|goes|gas|bus|plus|thus|dies|ties|lies)$/; // "this" is not two people named Thi
const NEAR = 100; // how close, in characters, two halves of a name must stand to count as one person
// Two letters are a name only when written like one: Li, not LI or li, and not the start of an ordinary sentence.
const TWO = /^(?:am|an|as|at|be|by|do|go|ha|he|hi|if|in|is|it|la|le|ma|me|mr|ms|my|no|of|oh|ok|on|or|pa|so|to|up|us|we)$/;
// Phone and Social Security numbers in any spacing. Used only to look for numbers already known.
const BETWEEN = '[ \\t./\u2010-\u2015-]{0,3}';
const ANY_PHONE = new RegExp('(?<!\\d)(?:\\+?1' + BETWEEN + ')?\\(?\\d{3}\\)?' + BETWEEN + '\\d{3}' + BETWEEN + '\\d{4}(?!\\d)', 'g'),
  ANY_SSN = new RegExp('(?<!\\d)\\d{3}' + BETWEEN + '\\d{2}' + BETWEEN + '\\d{4}(?!\\d)', 'g');
const digitsOf = (v) => v.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '');

const alnum = (c) => c !== undefined && /[\p{L}\p{N}]/u.test(c);
const digit = (c) => c !== undefined && c >= '0' && c <= '9';
const NONE = [];

function createMasker(roster) {
  let known = readRoster(roster);
  const forward = new Map(); // kind|value -> stand-in
  const back = new Map(); // stand-in -> the value exactly as it was written
  const numbers = {}; // the last number used, by kind of stand-in
  const same = new Map(); // kind|person or number, however written -> its number and how many written forms it has
  const halves = new Map(); // first word -> first or last names of patients already named in this chat
  const pieces = new Map(); // first word -> parts of names that were given a stand-in, as they were written
  const byWord = { all: new Map(), shapes: new Map() };
  const byDigits = { all: new Map(), shapes: new Map() };
  // Each value says whether it is only the helper's hunch. A hunch is not used on the AI tool's own instructions.
  const phones = new Map(),
    ssns = new Map(),
    births = new Map();
  const note = (table, k, hunch) => void ((!hunch || !table.has(k)) && table.set(k, !!hunch));
  const knows = (table, k, tool) => table.has(k) && !(tool && table.get(k));
  let hits = 0;
  let learnt = 0;
  let clock = 0; // counts names as they are met, to tell who was named last
  let opened = 0; // the clock when this request began

  // One number per person, phone or date. Every other way it was written gets its own ending, so it comes back exactly as written.
  const standIn = (word, value, who = value, base = value) => {
    const key = word + '|' + who + '|' + value;
    if (forward.has(key)) return forward.get(key);
    const add = (token, v) => {
      forward.set(word + '|' + who + '|' + v, token);
      back.set(token, v);
      return token;
    };
    let e = same.get(word + '|' + who);
    if (!e) {
      numbers[word] = (numbers[word] || 0) + 1;
      same.set(word + '|' + who, (e = { number: numbers[word], forms: 1 }));
      add(`[[${word}-${e.number}]]`, base);
      if (base === value) return forward.get(key);
    }
    return add(`[[${word}-${e.number}.${++e.forms}]]`, value);
  };
  // People the helper found, who are not on the list. "Zelda" after "Zelda Brisby" is the same person. "Zelda Morgan" is somebody else, and then "Zelda" alone could be either.
  const met = new Set(), // every word of their names
    others = []; // { words, who }
  let found = new Map(); // text -> what the helper saw in it, for this request
  // Van and Al can be first names, so a small word is dropped only inside a name or in small letters.
  const nameWords = (v) =>
    v
      .split(/[^\p{L}\p{M}\p{N}]+/u)
      .filter((x, i) => x.length > 1 && !(SMALL_PART.test(plain(x)) && (i || SMALL_PART.test(x))))
      .map((x) => plain(x));
  const sameName = (a, b) => (a.length === 1 || b.length === 1 ? a.some((x) => b.includes(x)) : a[0] === b[0] && a[a.length - 1] === b[b.length - 1]) || [...a].sort().join() === [...b].sort().join();
  const stranger = (value) => {
    const words = nameWords(value);
    if (!words.length) return standIn('Person', value);
    const same = others.filter((p) => sameName(words, p.words)),
      fuller = words.length > 1 && same.find((p) => p.words.length > 1);
    let one = fuller || (same.length === 1 ? same[0] : null);
    if (!one && same.length && words.length === 1) return standIn('Person', value, '?' + words[0]);
    if (!one) others.push((one = { words, who: words.join(' ') }));
    if (words.length > one.words.length) {
      one.words = words;
      learnt++;
    }
    for (const x of words)
      if (!met.has(x) && !SMALL_PART.test(x)) {
        met.add(x);
        learnt++;
      }
    return standIn('Person', value, one.who);
  };
  const valueStandIn = (word, value) => {
    const days = word === 'date' ? readDates(value) : NONE;
    return standIn(word, value, word === 'phone' || word === 'ssn' ? digitsOf(value) : days.find((d) => births.has(d)) || days[0] || value);
  };

  // Known values are looked up whole, by the few lengths they come in, so a long table costs no more than a short one.
  const remember = (kind, word, value, loose, hunch) => {
    if (kind === 'PHONE' && digitsOf(value).length === 10) return note(phones, digitsOf(value), hunch);
    if (kind === 'SSN') return note(ssns, digitsOf(value), hunch);
    if (kind === 'DATE' && readDates(value).length) return readDates(value).forEach((d) => note(births, d, hunch));
    const f = firstWord(value);
    if (!f) return;
    const table = kind !== 'ID' && digit(f.w[0]) ? byDigits : byWord;
    const old = table.all.get(value);
    if (old && !hunch) old.hunch = false;
    if (old) return;
    table.all.set(value, { value, kind, word, loose, hunch });
    table.shapes.set(f.lead + ',' + value.length, [f.lead, value.length]);
  };
  const learned = new Set();
  const learn = (kind, word, value, hunch) => {
    const key = word + '|' + value;
    if (!learned.has(key) && !(hunch && learned.has('?' + key))) {
      learned.add((hunch ? '?' : '') + key);
      learnt++;
      // A short or round number is too ordinary to look for in other people's text. It is still swapped in the model's own earlier turns.
      const enough = value.length >= 6 && (/[A-Za-z]/.test(value) ? value.replace(/\D/g, '').length >= 4 : !value.endsWith('000'));
      remember(kind, word, value, kind === 'ID' && !enough, hunch);
    }
    return valueStandIn(word, value);
  };
  const learnPerson = (p) => {
    if (p.named) return;
    p.named = true;
    learnt++;
    for (const seq of [...p.firsts, ...p.nicks, ...p.lasts])
      if (seq[0] === p.middle && seq.length === 1) continue;
      else if (seq.length > 1 || (seq[0].length > 1 && !EVERYDAY.has(seq[0]) && !TWO.test(seq[0]))) push(halves, seq[0], { seq, p });
      else if (seq[0].length > 1) push(halves, seq[0], { seq, p, quiet: true }); // an everyday word: it only settles whose name it is, once somebody else made it a name
  };
  // Expected today: each part of the name is hidden wherever it is written like a name, everyday word or not, and in small letters too unless it is an ordinary word.
  const learnToday = (p) => {
    learnPerson(p);
    if (!p.strict) p.strict = new Set(); // what was learned already; a nickname may arrive later
    const all = [...p.firsts, ...p.nicks, ...p.lasts],
      parts = all.flatMap((seq) => (seq.length > 1 ? seq.filter((w) => !PARTICLE.test(w)).map((w) => [w]) : [])); // the Jo in Jo Ann
    for (const seq of [...all, ...parts]) {
      const key = seq.join(' ');
      if (p.strict.has(key) || (seq.length === 1 && (key.length < 2 || key === p.middle))) continue;
      p.strict.add(key);
      learnt++;
      push(halves, seq[0], { seq, p, strict: true, small: seq.some((w) => w.length > 1 && !TWO.test(w) && (PERSON.has(w) || (!SMALL.has(w) && !EVERYDAY.has(w)))), rare: seq.some((w) => RARE.has(w)) });
    }
  };
  // Not expected today: a part of the name is hidden on its own only when it is no ordinary word. "Doris" goes, "Grace" and "Box" stay.
  const learnAlways = (p) => {
    if (!p.always) p.always = new Set();
    for (const seq of [...p.firsts, ...p.nicks, ...p.lasts]) {
      const key = seq.join(' ');
      if (p.always.has(key) || key === p.middle || (seq.length === 1 && (key.length < 3 || ordinary(key)))) continue;
      p.always.add(key);
      push(halves, seq[0], { seq, p, strict: true, small: true });
    }
  };
  const load = () => {
    for (const [kind, word, v] of known.values) remember(kind, word, v, false);
    for (const p of known.list) if (p.today) learnToday(p);
      else learnAlways(p);
  };
  load();
  // A newer copy of the list. It only adds: nobody covered earlier in this chat is uncovered by it.
  const update = (r) => {
    known = readRoster(r, known.list);
    load();
  };

  // The end of these words when they stand at word k, otherwise 0. The last one may carry a plural or possessive s.
  function endOf(text, ws, k, seq) {
    for (let j = 0; j < seq.length; j++) {
      const t = ws[k + j];
      if (!t || (j && (t.at - ws[k + j - 1].end > FAR || !GAP.test(text.slice(ws[k + j - 1].end, t.at))))) return 0;
      if (t.w !== seq[j]) {
        if (j < seq.length - 1 || NOT_PLURAL.test(t.w)) return 0;
        return t.w === seq[j] + 's' ? t.end - 1 : /(?:[sxz]|ch|sh)$/.test(seq[j]) && t.w === seq[j] + 'es' ? t.end - 2 : 0;
      }
    }
    return ws[k + seq.length - 1].end;
  }
  const capital = (ws, k, n) => ws.slice(k, k + n).some((t) => t.up);
  const spanOfName = (p, from, to, text, take, whole) => {
    const value = text.slice(from, to);
    // LUU588019498 is a member number, not Miguel Luu: a short name with a long number stuck to it goes whole. Vantrell20240315.jpg keeps its date.
    const dated = /^\p{Lu}\p{Ll}/u.test(value) && /^(?:(?:19|20)\d{6}|\d{4}(?:19|20)\d\d)(?!\d)/.test(text.slice(to, to + 9)); // Theo20240315
    const stuck = !dated && /^\p{L}{2,4}$/u.test(value) && text.slice(to, to + 40).match(/^\d{5,}/);
    if (stuck && take(from, value + stuck[0], 'ID', null, () => valueStandIn('id', value + stuck[0]))) return true;
    return take(from, value, 'NAME', p, () => {
      if (!whole) {
        const f = firstWordOf(value);
        if (!(pieces.get(f) || NONE).some((x) => x.value === value && x.p === p)) {
          push(pieces, f, { value, p });
          learnt++;
        }
      }
      return standIn('Patient', value, p.key, whole ? value : p.name);
    });
  };
  const firstWordOf = (v) => (readWords(v)[0] || { w: v }).w;

  // Finds a listed name written in full: "First Last", "First M. Last" or "Last, First".
  function fullNames(text, ws, take) {
    const found = [];
    for (let k = 0; k < ws.length; k++) {
      const most = known.longest.get(ws[k].w);
      if (!most) continue;
      for (const skipInitial of [false, true]) {
        let said = ws[k].w,
          n = 1,
          cut = 0,
          skipped = false;
        for (let j = k + 1; j < ws.length && n < most; j++) {
          const between = ws[j].at - ws[j - 1].end > FAR ? '' : text.slice(ws[j - 1].end, ws[j].at);
          if (!GAP.test(between)) {
            if (cut || !COMMA.test(between)) break;
            cut = n;
          }
          if (skipInitial && ws[j].w.length === 1) {
            skipped = true;
            continue;
          }
          n++;
          const before = said + ' ';
          said = before + ws[j].w;
          if (skipInitial && !skipped) continue;
          for (const s of ws[j].w.endsWith('s') ? [0, 1] : [0]) {
            const as = s ? said.slice(0, -1) : said,
              t = cut && known.turned.get(as),
              p = cut ? t && t.cut === cut && t.p : known.full.get(as);
            if (!p) continue;
            // "mark_read" and "bill.rate" are code, not Mark Read and Bill Rate.
            if (!capital(ws, k, j - k + 1) && !SPACES.test(between) && as.split(' ').every((w) => EVERYDAY.has(w))) continue;
            found.push({ p, k, last: j, from: ws[k].at, to: ws[j].end - s, turned: cut });
            break;
          }
        }
        if (!ws[k + 1] || (ws[k + 1].w.length !== 1 && !(ws[k + 2] && ws[k + 2].w.length === 1))) break;
      }
    }
    // "First Last" is preferred to "Last, First", then the longer name. Relatives in a row ("Ann Lee, Bo Lee") can be read both ways,
    // so whatever a losing match still holds is swapped piece by piece.
    found.sort((x, y) => (x.turned ? 1 : 0) - (y.turned ? 1 : 0) || y.to - y.from - (x.to - x.from) || x.from - y.from);
    const piece = (x) => {
      for (let j = x.k; j <= x.last; j++) if (spanOfName(x.p, ws[j].at, Math.min(ws[j].end, x.to), text, take)) learnPerson(x.p);
    };
    const whole = found.filter((x) => !LINE.test(text.slice(x.from, x.to)));
    whole
      .filter((x) => {
        learnPerson(x.p);
        return !spanOfName(x.p, x.from, x.to, text, take, !x.turned);
      })
      .forEach(piece);
    // A name that runs over a line break may be two rows of a table, so the rows are read first and this only gets what they leave.
    return () => found.filter((x) => !whole.includes(x)).forEach(piece);
  }

  // Written like a name: with a capital, or a word that is nothing else.
  const nameLike = (ws, k, seq) => capital(ws, k, seq.length) || seq.some((w) => w.length > 2 && !EVERYDAY.has(w));
  // First and last name in separate fields, the way practice software writes them: both halves of one listed name, close together.
  // The closest halves belong together, and halves in one row before halves in two.
  function splitNames(text, ws, take, linesLater) {
    const found = [];
    for (let k = 0; k < ws.length; k++) {
      if (!known.lastWords.has(ws[k].w)) continue;
      const look = (j) => {
        for (const { p, l, f } of known.pairs.get(ws[k].w + ' ' + ws[j].w) || NONE) {
          const lastEnd = endOf(text, ws, k, l),
            firstEnd = endOf(text, ws, j, f);
          if (!lastEnd || !firstEnd || !nameLike(ws, k, l) || !nameLike(ws, j, f)) continue;
          if (j < k + l.length && k < j + f.length) continue; // the John in St. John is not a first name
          const between = j < k ? text.slice(firstEnd, ws[k].at) : text.slice(lastEnd, ws[j].at);
          found.push({ p, k, j, f, lastEnd, firstEnd, cost: between.length + (ROW.test(between) ? 2000 : 0) + (LINE.test(between) ? 1000 : 0) });
        }
      };
      for (let j = k - 1; j >= 0 && ws[k].at - ws[j].at <= NEAR; j--) look(j);
      for (let j = k + 1; j < ws.length && ws[j].at - ws[k].at <= NEAR; j++) look(j);
    }
    found.sort((x, y) => x.cost - y.cost || x.k - y.k);
    const last = (x) => spanOfName(x.p, ws[x.k].at, x.lastEnd, text, take),
      first = (x) => spanOfName(x.p, ws[x.j].at, x.firstEnd, text, take);
    // A half that already belongs to somebody is not borrowed: "Mina Hope is here. Hope this helps."
    const both = (x) => {
      if (!take.free(ws[x.k].at) || !take.free(ws[x.j].at)) return;
      learnPerson(x.p);
      last(x);
      first(x);
    };
    found.filter((x) => x.cost < 1000).forEach(both);
    linesLater();
    found.filter((x) => x.cost >= 1000).forEach(both);
    // One half is left over: "Maria and Jose Quillfeather". An everyday word, or somebody else's name in full (Dr. Maria Kim), is left alone.
    for (const x of found) {
      const a = take.free(ws[x.j].at),
        t = a ? ws[x.j] : ws[x.k],
        next = ws[x.j + x.f.length];
      if (a === take.free(ws[x.k].at) || !t.up || t.w.length < 3 || EVERYDAY.has(t.w)) continue;
      if (a && next && next.up && !EVERYDAY.has(next.w) && SPACES.test(text.slice(x.firstEnd, next.at))) continue;
      learnPerson(x.p);
      if (a) first(x);
      else last(x);
    }
  }
  // The first or the last name alone, of a patient already named in this chat. When two patients share it, it is the one named last before it.
  function namedAlready(text, ws, take, own) {
    const met = take.names().sort((x, y) => x.from - y.from);
    let m = 0;
    const meet = (until) => {
      for (; m < met.length && met[m].from < until; m++) met[m].p.seen = ++clock;
    };
    for (let k = 0; k < ws.length; k++) {
      const t = ws[k];
      let best = null;
      const ends = new Map(); // a shorter reading, for when part of the longest one is already somebody else's
      const offer = (p, end) => {
        if (!ends.has(end)) ends.set(end, p);
        const seen = p.seen > opened ? p.seen : 0;
        if (!best || end > best.end || (end === best.end && seen > best.seen)) best = { p, end, seen };
      };
      const w = [t.w, ...(t.w.endsWith('s') ? [t.w.slice(0, -1)] : []), ...(t.w.endsWith('es') ? [t.w.slice(0, -2)] : [])];
      const fits = (h, end) => t.up || h.small || (h.strict && (t.w.length > 2 || /^(?:ma|ha|pa)$/.test(t.w)) && speaksOfAPerson(text, ws, k, end, h.rare));
      if (halves.size) {
        for (const x of w) {
          for (const h of halves.get(x) || NONE) {
            if (h.quiet || (t.w === 'don' && /^['\u2019]t\b/i.test(text.slice(t.end, t.end + 3)))) continue; // "don't" is not Don
            const end = endOf(text, ws, k, h.seq);
            if (
              !end ||
              !fits(h, end) ||
              (!h.strict && /^-\p{Lu}/u.test(text.slice(end, end + 2))) ||
              (h.seq[0].length === 2 && h.seq.length === 1 && text.slice(t.at + 1, t.end) === text.slice(t.at + 1, t.end).toUpperCase())
            )
              continue;
            offer(h.p, end);
          }
        }
      }
      // The model's own earlier words came back with the real name in them, so there every part already swapped is swapped again.
      if (own)
        for (const x of pieces.get(t.w) || NONE)
          if (text.startsWith(x.value, t.at) && !alnum(text[t.at + x.value.length])) offer(x.p, t.at + x.value.length);
      if (!best) continue;
      meet(t.at);
      // Ask again now that everybody named before this word has been counted.
      const seen = (p) => (p.seen > opened ? p.seen : 0);
      for (const x of w) for (const h of halves.get(x) || NONE) if ((h.quiet || fits(h, best.end)) && endOf(text, ws, k, h.seq) === best.end && seen(h.p) > seen(best.p)) best.p = h.p;
      if (spanOfName(best.p, t.at, best.end, text, take)) best.p.seen = ++clock;
      else for (const [end, p] of [...ends].sort((x, y) => y[0] - x[0])) if (end < best.end && spanOfName(p, t.at, end, text, take)) break;
    }
    meet(Infinity);
  }
  // A value seen before, or on the list, at place i.
  function knownValue(text, i, table, o, take) {
    for (const [lead, size] of table.shapes.values()) {
      const start = i - lead;
      const e = start < 0 ? undefined : table.all.get(text.slice(start, start + size));
      if (!e || (e.loose && !o.own) || (e.hunch && o.tool) || (e.kind === 'ID' ? alnum : digit)(text[start + size])) continue;
      take(start, e.value, e.kind, null, () => valueStandIn(e.word, e.value));
    }
  }

  // opt.key: the field this value sits in. opt.own: the model's own earlier words, which this guard restored. opt.keep: stand-ins here are the guard's own.
  // Text that cannot be read is left out rather than sent as it was. The chat goes on.
  function mask(text, counts, opt) {
    try {
      return swap(text, counts, opt);
    } catch (e) {
      counts.WITHHELD = (counts.WITHHELD || 0) + 1;
      return '(PHI Guard could not read this part, so it was left out.)';
    }
  }
  function swap(text, counts, opt) {
    if (typeof text !== 'string' || text.length < 2) return text;
    const o = opt || {};
    const spans = [];
    let taken = null;
    // Everything is found on the original text first and swapped once at the end, so nothing is ever swapped twice.
    const take = (from, value, kind, p, make) => {
      const to = from + value.length;
      if (!value || from < 0) return false;
      if (!taken) taken = new Uint8Array(text.length);
      for (let i = from; i < to; i++) if (taken[i]) return false;
      taken.fill(1, from, to);
      spans.push({ from, to, kind, p, make });
      return true;
    };
    take.free = (i) => !taken || !taken[i];
    take.names = () => spans.filter((x) => x.p);

    let open = text; // the text with every picture blanked out
    if (text.length > 200) {
      open = text.replace(BLOB, (x, at) => (isPath(x) || !take(at, x, null, null, () => x) ? x : ' '.repeat(x.length)));
    }
    if (text.includes('[[')) {
      // Text that only looks like a stand-in gets one of its own, so it comes back as it was.
      for (const x of text.matchAll(TOKEN_G)) take(x.index, x[0], null, null, o.keep ? () => x[0] : () => standIn('text', x[0]));
    }
    const hasDigit = /\d/.test(text);
    const ws = known.list.length || met.size || (hasDigit && byWord.all.size) ? readWords(open) : NONE;
    // A birth date with the month in letters goes before names: the April in "April 14, 1972" is not the patient April.
    if (hasDigit && known.list.length) {
      const early = (x, word) => {
        if (!/[a-z]{3}/i.test(x[0]) || !take(x.index, x[0], 'DATE', null, () => learn('DATE', word, x[0]))) return;
        // "Grace, May 26, 1948" for Grace May: the date has her last name, so her first name goes by itself.
        const k = ws.findIndex((t) => t.at >= x.index),
          m = ws[k],
          prev = ws[k - 1];
        if (!m || !prev || m.at > x.index + 6 || !/^[ ,.]{1,3}$/.test(text.slice(prev.end, m.at))) return;
        const p = known.full.get(prev.w + ' ' + m.w) || known.full.get(m.w + ' ' + prev.w);
        if (p) spanOfName(p, prev.at, prev.end, text, take);
      };
      for (const [kind, word, re] of RULES) if (kind === 'DATE') for (const x of open.matchAll(re)) early(x, word);
      if (births.size) for (const x of open.matchAll(ANY_DATE)) if (readDates(x[0]).some((d) => knows(births, d, o.tool))) early(x, 'date');
    }
    if (known.list.length) {
      splitNames(text, ws, take, fullNames(text, ws, take));
      namedAlready(text, ws, take, o.own);
    }
    if (hasDigit) {
      const value = (kind, word) => (x) => take(x.index, x[0], kind, null, () => learn(kind, word, x[0]));
      const whole = { index: 0, 0: text };
      if (o.key && DATE_KEY.test(o.key) && DATE_ALL.test(text)) value('DATE', 'date')(whole);
      if (o.key && SSN_KEY.test(o.key) && SSN_ALL.test(text)) value('SSN', 'ssn')(whole);
      for (const [kind, word, re] of RULES)
        for (const x of open.matchAll(re)) if (kind !== 'PHONE' || !TOLL_FREE.test(digitsOf(x[0])) || phones.has(digitsOf(x[0]).slice(-10))) value(kind, word)(x);
      if (o.key && ID_KEY.test(o.key) && ID_ALL.test(text)) value('ID', 'id')(whole);
      if (phones.size) for (const x of open.matchAll(ANY_PHONE)) if (knows(phones, digitsOf(x[0]), o.tool)) value('PHONE', 'phone')(x);
      if (ssns.size) for (const x of open.matchAll(ANY_SSN)) if (knows(ssns, digitsOf(x[0]), o.tool)) value('SSN', 'ssn')(x);
      if (births.size) for (const x of open.matchAll(ANY_DATE)) if (readDates(x[0]).some((d) => knows(births, d, o.tool))) value('DATE', 'date')(x);
      if (byWord.all.size) for (const { at: i, inside } of ws) if (!inside) knownValue(text, i, byWord, o, take);
      if (byDigits.all.size) for (const x of open.matchAll(/\d+/g)) knownValue(text, x.index, byDigits, o, take);
    }
    // Last, so the list always wins: what the helper saw in this text, then anybody it met earlier in the chat.
    for (const x of found.get(text) || NONE) {
      const v = text.slice(x.from, x.to);
      if (x.kind !== 'name') take(x.from, v, x.kind.toUpperCase(), null, () => learn(x.kind.toUpperCase(), x.kind, v, true));
      else if (!take(x.from, v, 'PERSON', null, () => stranger(v))) for (const y of v.matchAll(/[\p{L}\p{M}]{2,}/gu)) take(x.from + y.index, y[0], 'PERSON', null, () => stranger(y[0]));
    }
    if (met.size && !o.tool) for (const t of ws) if (t.w.length > 2 && met.has(t.w) && !ordinary(t.w)) take(t.at, text.slice(t.at, t.end), 'PERSON', null, () => stranger(text.slice(t.at, t.end)));
    if (!spans.length) return text;

    spans.sort((x, y) => x.from - y.from);
    let out = '';
    let done = 0;
    for (const x of spans) {
      out += text.slice(done, x.from) + x.make();
      done = x.to;
      if (x.kind) counts[x.kind] = (counts[x.kind] || 0) + 1;
      hits++;
    }
    return out + text.slice(done);
  }

  // inJson: the text is a piece of JSON, so a value put into it is written the way JSON writes it.
  const restore = (text, inJson) => {
    if (typeof text !== 'string' || !text.includes('[[')) return text;
    return text.replace(TOKEN_G, (t) => (!back.has(t) ? t : inJson ? JSON.stringify(back.get(t)).slice(1, -1) : back.get(t)));
  };
  return {
    mask,
    restore,
    update,
    expect: (seen) => {
      found = seen;
    }, // what the helper saw, by text
    begin: () => {
      opened = clock;
    }, // a new request is read from its start
    hits: () => hits,
    learned: () => learnt,
    people: () => known.list.length,
    skipped: () => known.skipped,
    has: () => new Set(known.values.map((v) => v[1])),
    kept: () => ({ ...numbers }),
  };
}
if (typeof module !== 'undefined') module.exports = { createMasker, readRoster, TOKEN_SRC, TOKEN_G, ordinary, NAME_FIELD, TOLL_FREE, SMALL_PART, PERSON_AFTER, blank };
