// node art/build.mjs           writes the pictures and try-it.html
// node art/build.mjs --check   fails if any of them is out of date
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';
import { Layer } from './draw.mjs';
import * as pictures from './pictures.mjs';
const { story } = createRequire(import.meta.url)('../demo.js');
const HERE = new URL('.', import.meta.url).pathname, ROOT = path.join(HERE, '..'), read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const table = (R) => {
  const T = R.tools, a = T["PHI Guard, live list and today's schedule"], b = T['Presidio, set up for this job, same list'], c = T['Presidio, as it comes'], n = R.counts, row = (name, k, count) => `| ${name} (${count}) | ${a[k]}% | ${b[k]}% | ${c[k]}% |`;
  return [`${R.sentences} sentences written by a separate AI model that was not shown the code, and filled in three times each with invented patients. We opened them once the guard was finished. Three small fixes from a separate review came after that, and the numbers did not change. December 2026.`, '', '| | PHI Guard | Presidio, set up for this, same list | Presidio, as it comes |', '|---|---|---|---|', row('Full names hidden', 'full name', n['full name']), row('First or last name alone', 'one name alone', n['one name alone']), row('Phone numbers', 'phone', n.phone), row('Birth dates', 'birth date', n['birth date']), row('Social Security numbers', 'Social Security number', n['Social Security number']), row('Member and chart numbers', 'member or chart number', n['member or chart number']), row('**Ordinary things hidden by mistake**, less is better', 'hidden by mistake', n['ordinary things']), '', `PHI Guard had the patient list and a day sheet of 40 people with the patient on it. Without the day sheet, a name alone was hidden ${T['PHI Guard, live list']['one name alone']}% of the time, which is behind Presidio. With no list at all, it hides no names.`].join('\n');
};
const out = { 'art/hero.svg': pictures.hero(), 'art/how.svg': pictures.how(), 'art/live-list.svg': pictures.live(), 'art/social.svg': pictures.social() };
if (fs.existsSync(path.join(ROOT, 'bench/results.json'))) out['art/results.svg'] = pictures.scoreboard(JSON.parse(read('bench/results.json')));
// The numbers on the front page come from the saved results, so the two cannot disagree.
if (fs.existsSync(path.join(ROOT, 'README.md')) && fs.existsSync(path.join(ROOT, 'bench/results.json'))) out['README.md'] = read('README.md').replace(/<!-- results -->[\s\S]*<!-- \/results -->/, () => '<!-- results -->\n' + table(JSON.parse(read('bench/results.json'))) + '\n<!-- /results -->');
const script = '\n' + read('mask.js').trim() + '\n' + read('art/try-it.js').trimEnd() + '\n', s = story();
const fills = { HASH: 'sha256-' + crypto.createHash('sha256').update(script).digest('base64'), TOOTH: new Layer().tooth(0, 0).svg(), NAME: new Layer().text('PHI GUARD', 0, 0, 'bone').svg(), NOTE: s.note + '\n\nMaya called back. ' + s.walkIn, SCRIPT: script };
out['try-it.html'] = read('art/try-it.template.html').replace(/\{\{(\w+)\}\}/g, (m, k) => fills[k]);

const old = Object.keys(out).filter((f) => !fs.existsSync(path.join(ROOT, f)) || read(f) !== out[f]);
if (process.argv.includes('--check')) { if (old.length) { console.error('Out of date: ' + old.join(', ') + '. Run npm run build.'); process.exit(1); } console.log('Everything is up to date.'); }
else { for (const f of old) fs.writeFileSync(path.join(ROOT, f), out[f]); console.log(old.length ? 'Wrote ' + old.join(', ') : 'Nothing to change.'); }
