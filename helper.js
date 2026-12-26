// The local helper: a small AI model that runs on this computer and points at words that look like a person nobody put on the list.
// It only ever adds hiding. It never sees the internet, and it never decides that something may leave.
'use strict';
const fs = require('fs');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const { createRequire } = require('module');
const path = require('path');
const { ordinary, NAME_FIELD, TOLL_FREE, SMALL_PART, PERSON_AFTER, blank } = require('./mask.js');

const MOST = 480; // word pieces per reading; the model was made for 512
const OVERLAP = 60; // word pieces read again in the next part
const ENDLESS = 30; // letters. A longer run is a checksum or a key, never a name
const plain = (w) => w.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '');

// Words and single marks, with their places, then the model's word pieces.
function pieces(text, vocab) {
  const out = [];
  for (const x of text.matchAll(/[\p{L}\p{M}\p{N}]+|[^\s\p{L}\p{M}\p{N}]/gu)) {
    const w = plain(x[0]),
      ids = [];
    let from = 0;
    while (from < w.length && w.length <= ENDLESS) {
      let to = w.length,
        id;
      for (; to > from; to--) if ((id = vocab.get((from ? '##' : '') + w.slice(from, to))) !== undefined) break;
      if (id === undefined) break;
      ids.push(id);
      from = to;
    }
    out.push({ from: x.index, to: x.index + x[0].length, ids: from < w.length || !ids.length ? [vocab.get('[UNK]')] : ids });
  }
  return out;
}

const GROUPS = [
  ['name', /-(?:first_name|last_name|user_name)$/],
  ['phone', /-(?:phone_number|fax_number)$/],
  ['date', /-date_of_birth$/],
  ['id', /-(?:medical_record_number|health_plan_beneficiary_number|customer_id|account_number|unique_id|ssn|tax_id)$/],
  ['email', /-email$/],
  ['place', /-street_address$/],
];

async function openHelper(dir, ort) {
  if (!ort) ort = createRequire(path.join(dir, 'x.js'))('onnxruntime-node');
  const vocab = new Map(Object.entries(JSON.parse(fs.readFileSync(path.join(dir, 'tokenizer.json'), 'utf8')).model.vocab)),
    labels = JSON.parse(fs.readFileSync(path.join(dir, 'id2label.json'), 'utf8')),
    count = Object.keys(labels).length,
    group = Array.from({ length: count }, (_, i) => GROUPS.findIndex(([, re]) => re.test(labels[i]))),
    session = await ort.InferenceSession.create(path.join(dir, 'model_int8.onnx'), { intraOpNumThreads: 2, graphOptimizationLevel: 'all' }),
    CLS = vocab.get('[CLS]'),
    SEP = vocab.get('[SEP]');
  const names = session.inputNames;
  async function read(ids) {
    const n = ids.length,
      t = (f) => new ort.Tensor('int64', BigInt64Array.from(ids, f), [1, n]),
      feeds = { input_ids: t((x) => BigInt(x)), attention_mask: t(() => 1n) };
    if (names.includes('token_type_ids')) feeds.token_type_ids = t(() => 0n);
    return (await session.run(feeds))[session.outputNames[0]].data;
  }
  // Every word with how sure the model is, 0 to 1, that it belongs to each group.
  async function look(all, alive) {
    const text = blank(all);
    const words = pieces(text, vocab).map((w) => ({ ...w, score: new Float64Array(GROUPS.length) }));
    for (let i = 0; i < words.length; ) {
      const ids = [CLS],
        at = [];
      let j = i;
      for (; j < words.length && ids.length + words[j].ids.length < MOST; j++) {
        at.push(ids.length);
        ids.push(...words[j].ids);
      }
      if (j === i) j++; // one endless word: nothing to read
      else {
        ids.push(SEP);
        const y = await read(ids);
        for (let k = i; k < j; k++)
          for (let q = 0; q < words[k].ids.length; q++) {
            const row = (at[k - i] + q) * count;
            let top = -Infinity,
              sum = 0;
            const g = new Float64Array(GROUPS.length);
            for (let c = 0; c < count; c++) top = Math.max(top, y[row + c]);
            for (let c = 0; c < count; c++) {
              const e = Math.exp(y[row + c] - top);
              sum += e;
              if (group[c] >= 0) g[group[c]] += e;
            }
            for (let c = 0; c < g.length; c++) words[k].score[c] = Math.max(words[k].score[c], g[c] / sum);
          }
      }
      if (j >= words.length) break;
      let back = j;
      for (let n = 0; back > i + 1 && (n += words[back - 1].ids.length) <= OVERLAP; ) back--;
      i = back;
      await new Promise(setImmediate); // other replies keep flowing in between
      if (alive && !alive()) return null;
    }
    return words;
  }
  return {
    look,
    find: async (text, alive) => {
      const words = await look(text, alive);
      return words && strangers(text, words); // null: nobody is waiting for it any more
    },
  };
}
// What the model says is a hunch. These rules decide. Everything here can only add hiding.
const SURE = 0.5,
  MAYBE = 0.1,
  VERY = 0.9;
const MONTH = /^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)$/;
const NOBODY = new Set(
  `mon tue tues wed weds thu thur thurs fri sat sun monday tuesday wednesday thursday friday saturday sunday am pm est pst cst mst today tomorrow
  aetna cigna humana metlife guardian delta dental anthem bcbs blue cross shield united healthcare uhc ameritas principal lincoln financial unum sunlife geha
  medicare medicaid medi cal tricare chip dentaquest careington connection ppo hmo dhmo eob era cob uci npi tin ein ssn dob pcp pa pas ortho endo perio pedo prostho hyg
  dentrix eaglesoft opendental curve denticon dexis weave nexhealth carestream sidexis schick itero cerec invisalign emax zirconia pfm rct srp fmx bwx pano ceph prophy
  dds dmd rdh cda da dr mr mrs ms miss md phd id ids mrn hipaa phi pii csv json sql api url http https html id_ null none true false undefined select from where like update insert join
  group order patient patients pt pts guarantor subscriber insured member chart claim claims name first last phone email address date birth office doctor hygienist assistant
  front desk lab carrier insurance plan crown bridge implant denture molar exam cleaning recall recare hygiene panoramic veneers veneer inlay onlay sealant fluoride
  hi hey hello thanks thank thx please pls sorry yes no ok okay re fw fwd cc bcc st ave rd blvd apt suite ca ny tx fl usa america american
  pat ledger appt appts maint whitening bitewing bitewings acct clm adt preauth prior bruxism reline kiosk nitrous guar portal premed nkda lvm vm eft bal dos twice mismatch matches
  balance status verif flag field plain ilike billing occlusal pulpitis abutment sulfa jira cron pytest import export kid kids caller mornings evenings
  mastercard visa amex paypal stripe google microsoft excel word outlook grafana kafka redis jinja docker kubernetes python java javascript typescript rust golang react angular django flask node linux ubuntu debian windows postgres postgresql mysql sqlite mongo mongodb prometheus terraform ansible github gitlab bitbucket vercel netlify supabase firebase heroku aws azure oracle codex gemini llama
  code opts args ctx req res err el els idx cfg env tmp str num obj fn func init util utils mcp cli ui ux src lib dist readme todo fixme and or not gmail slack zoom claude chatgpt openai anthropic`.split(/\s+/),
);
const CUE = /(?:\b(?:mr|mrs|ms|miss|mx|dr|doctor)\.?|\b(?:daughter|son|wife|husband|spouse|mother|father|mom|dad|sister|brother|guardian|parent|patient|pt|named|name is|this is|attn:?|dear|hi|hello|thanks,|spoke (?:with|to)|signed,?))[ \t]+$/i;
const LIKE = /\b(?:name|patient|last|first)\w*\s+(?:i?like)\s+['"]%?$/i;
const NOT_AN_ID = /(?:claim|clm|case|ref|reference|auth|pre-?auth|code|cdt|ada|tooth|#t|group|grp|policy group|payer|invoice|inv|check|ticket|order|npi|tin|ein|zip|build|run|job|commit|port|pid|version|\$)[\s#:.-]*(?:id|no\.?|number|#)?[\s#:.=-]*$/i;
const PHONE = /(?<![\d-])(?:\+?1[ .-]?)?\(?\d{3}\)?[ .\u2010-\u2015-]{0,2}\d{3}[ .\u2010-\u2015-]?\d{4}(?![\d-])/g;
const PHONE_CUE = /(?:phone|cell|mobile|tel|call|text|sms\w*|to|ph|#|contact)["']?[\s:=>.]*["']?$/i;
const ID_CUE = /\b(?:charts?|member|mrn|medical record|patnum|subscriber)\b[^\n.;]{0,24}$/i;
const COMPANY = /\b(?:henry schein|jane street|patterson dental|benco dental|burkhart dental)\b/gi;
const LONG_AGO = 6; // years. An older date in office text is nearly always a birth date
// 2019-04-02 is how computers write any day, so there only a grown-up's birth year counts by itself. With a time behind it, it is a time stamp.
const longAgo = (d, next) => {
  const y = Number((d.match(/(?:19|20)\d{2}/) || [9999])[0]),
    iso = /^\d{4}-/.test(d);
  return !(iso && next === 'T') && y <= new Date().getFullYear() - (iso ? 18 : LONG_AGO);
};
const WHOLE_DATE = /(?<!\d)(?:\d{1,2}[\/.-]\d{1,2}[\/.-](?:19|20)?\d{2}|(?:19|20)\d{2}-\d{1,2}-\d{1,2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.? \d{1,2},? (?:19|20)\d{2})(?!\d)/gi;
const AN_ID = /(?<![\p{L}\p{N}])(?!(?:19|20)\d{2}-\d{2}-\d{2})(?=[A-Z0-9-]*\d{3})[A-Z0-9][A-Z0-9-]{4,19}(?![\p{L}\p{N}])/gu;

// Twenty letters and digits in one run: a checksum or a key.
const inChecksum = (text, at) => text.slice(Math.max(0, at - 40), at).match(/[a-z\d]*$/i)[0].length + text.slice(at, at + 40).match(/^[a-z\d]*/i)[0].length >= 20;

// Places in the text that should be hidden though nobody on the list explains them: [{ from, to, kind }].
function strangers(text, words) {
  const out = [],
    named = [];
  const w = words.filter((x) => /\p{L}/u.test(text.slice(x.from, x.to)));
  const raw = w.map((x) => text.slice(x.from, x.to)),
    low = raw.map(plain),
    gap = (i) => (i > 0 ? text.slice(w[i - 1].to, w[i].from) : '\n');
  const firms = [...text.matchAll(COMPANY)].map((x) => [x.index, x.index + x[0].length]);
  const could = (i) => !firms.some(([a, b]) => w[i] && w[i].from >= a && w[i].to <= b) && raw[i] && raw[i].length > 1 && /^[\p{L}\p{M}]+$/u.test(raw[i]) && !NOBODY.has(low[i]) && !(raw[i] === low[i] && PERSON_AFTER.test(low[i])) && !/\p{Ll}\p{Lu}/u.test(raw[i].replace(/^(?:Mc|Mac|De|Di|La|Le|Van|Fitz|Du|Da)(?=\p{Lu})/u, ''));
  for (let i = 0; i < w.length; i++) {
    named[i] = 0;
    if (!could(i)) continue;
    const p = w[i].score[0],
      up = /^\p{Lu}/u.test(raw[i]),
      common = ordinary(low[i]),
      before = text.slice(Math.max(0, w[i].from - 30), w[i].from),
      cue = CUE.test(before),
      field = NAME_FIELD.test(before) || LIKE.test(before),
      odd = w[i].ids.length > 1 && !common; // not a word the model knows whole: most often a name
    if (MONTH.test(low[i]) && !field && (/^\W{0,2}\d/.test(text.slice(w[i].to, w[i].to + 3)) || /\d\W?$/.test(before) || p < VERY)) continue;
    const need = field ? (common ? 0.02 : 0) : odd ? (up ? 0.02 : MAYBE) : common ? (up ? (cue ? MAYBE : SURE) : VERY) : MAYBE;
    if ((p >= need && (p > 0 || field)) || (cue && up && !common && raw[i] !== raw[i].toUpperCase())) named[i] = p || 0.01;
  }
  // The other half of a name the model saw half of: "Era Forgey", "Cowger, Oliver".
  for (let i = 0; i < w.length; i++)
    if (!named[i] && could(i) && /^\p{Lu}/u.test(raw[i]) && !MONTH.test(low[i]))
      if ((named[i - 1] >= SURE && /^(?: |, )$/.test(gap(i)) && w[i].score[0] > 0.03) || (named[i + 1] >= SURE && /^(?: |, )$/.test(gap(i + 1)) && w[i].score[0] > 0.03)) named[i] = 0.01;
  // "Juan de la Cruz": the small words in the middle belong to the name.
  for (let i = 1; i < w.length; i++)
    if (named[i - 1] && !named[i] && SMALL_PART.test(low[i])) {
      let k = i;
      while (k < w.length && k - i < 3 && SMALL_PART.test(low[k]) && gap(k) === ' ') k++;
      if (k < w.length && gap(k) === ' ' && (named[k] || (/^\p{Lu}/u.test(raw[k]) && could(k) && !ordinary(low[k])))) for (; i <= k; i++) named[i] = named[i] || 0.01;
    }
  for (let i = 0; i < w.length; i++)
    if (named[i]) {
      const last = out[out.length - 1];
      if (last && last.kind === 'name' && last.i === i - 1 && /^(?: |-|['\u2019])$/.test(gap(i)) && last.n < 6) Object.assign(last, { to: w[i].to, i, n: last.n + 1 });
      else out.push({ from: w[i].from, to: w[i].to, kind: 'name', i, n: 1 });
    }
  const best = (from, to, g) => {
    let a = 0,
      b = words.length,
      m = 0;
    while (a < b) {
      const c = (a + b) >> 1;
      if (words[c].to > from) b = c;
      else a = c + 1;
    }
    for (; a < words.length && words[a].from < to; a++) m = Math.max(m, words[a].score[g]);
    return m;
  };
  if (/\d{3}/.test(text)) {
    for (const x of text.matchAll(PHONE)) {
      const d = x[0].replace(/\D/g, '');
      if (!TOLL_FREE.test(d) && !/^429496729[56]$/.test(d) && !inChecksum(text, x.index) && (/\D/.test(x[0].slice(1)) || /^\+?1?[2-9]\d\d[2-9]\d{6}$/.test(x[0]) || PHONE_CUE.test(text.slice(Math.max(0, x.index - 20), x.index))) && !NOT_AN_ID.test(text.slice(Math.max(0, x.index - 24), x.index))) out.push({ from: x.index, to: x.index + x[0].length, kind: 'phone' });
    }
    for (const x of text.matchAll(WHOLE_DATE)) if (best(x.index, x.index + x[0].length, 2) >= SURE || longAgo(x[0], text[x.index + x[0].length])) out.push({ from: x.index, to: x.index + x[0].length, kind: 'date' });
    for (const x of text.matchAll(AN_ID))
      if (text[x.index - 1] !== '/' && !/^D\d{4}$/.test(x[0]) && !/^(?:CLM|CL|PA|RC|INV|REF|AUTH)-?\d/.test(x[0]) && !/^1?-?8\d\d-/.test(x[0]) && !NOT_AN_ID.test(text.slice(Math.max(0, x.index - 24), x.index)) && (best(x.index, x.index + x[0].length, 3) >= 0.2 || /^[A-Z]{2,3}\d{5,12}$/.test(x[0]) || ID_CUE.test(text.slice(Math.max(0, x.index - 40), x.index))))
        out.push({ from: x.index, to: x.index + x[0].length, kind: 'id' });
  }
  return out.map(({ from, to, kind }) => ({ from, to, kind }));
}

// Getting the helper: fixed versions, and every model file must match its fingerprint.
const FROM = 'https://huggingface.co/OpenMed/OpenMed-PII-ClinicalE5-Small-33M-v1-onnx-android/resolve/79f7db205869b1be4be23ac4f42aa95bdedc5aee/';
const FILES = {
  'model_int8.onnx': '48a0b2e9269933bef0cf8913239d07996fa2afb107cd223ced95c8decd24ae6b',
  'tokenizer.json': 'cb374d6bc042c22455946f4e09a89d29882a199fdaf8fb25be00dc8b8857a448', // the public fingerprint of a public file, not a secret. gitleaks:allow
  'id2label.json': '40f57c6fa3d84775c7d3cd58d6ef3c4736250261f08572cbbaef1290b577c898',
};
const RUNTIME = 'onnxruntime-node@1.31.1';
async function fetchFile(url, to, sha256) {
  const r = await fetch(url);
  if (!r.ok) throw new Error('the download answered ' + r.status);
  const body = Buffer.from(await r.arrayBuffer());
  if (crypto.createHash('sha256').update(body).digest('hex') !== sha256) throw new Error('a downloaded file is not the file that was expected, so it was thrown away');
  fs.writeFileSync(to, body);
}
// helper-lock.json names every program npm may bring, each with its fingerprint. npm refuses anything else.
function installRuntime(dir) {
  const lock = require('./helper-lock.json');
  fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ name: lock.name, private: true, dependencies: lock.packages[''].dependencies }));
  fs.writeFileSync(path.join(dir, 'package-lock.json'), JSON.stringify(lock));
  const r = spawnSync('npm', ['ci', '--ignore-scripts', '--no-audit', '--no-fund'], { cwd: dir, stdio: 'ignore', shell: process.platform === 'win32' });
  if (r.status !== 0) throw new Error('npm could not install the program that runs the model');
}
async function addHelper(dir, say) {
  fs.mkdirSync(dir, { recursive: true });
  for (const f of Object.keys(FILES)) {
    say('  ' + f);
    await fetchFile(FROM + f, path.join(dir, f), FILES[f]);
  }
  say('  ' + RUNTIME);
  installRuntime(dir);
  await (await openHelper(dir)).find('ready');
  fs.writeFileSync(path.join(dir, 'ready'), '');
}
module.exports = { openHelper, addHelper, installRuntime, fetchFile, pieces, strangers };
