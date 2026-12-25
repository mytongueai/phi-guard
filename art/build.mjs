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
  const T = R.tools, n = R.counts, others = ['OpenAI Privacy Filter', 'OpenMed', 'Presidio'], ours = T["PHI Guard, live list and today's schedule"], bare = T['PHI Guard, no list'];
  const ROWS = [['Full names hidden', 'full name'], ['First or last name alone', 'one name alone'], ['Phone numbers', 'phone'], ['Birth dates', 'birth date'], ['Social Security numbers', 'Social Security number'], ['Member and chart numbers', 'member or chart number'], ['**Ordinary things hidden by mistake**, less is better', 'hidden by mistake', 'ordinary things']];
  const grid = (first, mine, way) => ['| | ' + [first, ...others].join(' | ') + ' |', '|---|---|---|---|---|', ...ROWS.map(([name, k, c]) => `| ${name} (${n[c || k]}) | ` + [mine, ...others.map((o) => T[o + ', ' + way])].map((t) => t[k] + '%').join(' | ') + ' |')];
  return [`${R.sentences} sentences written by a separate AI model that was not shown the code, filled in three times each with invented patients. Nobody opened them until the guard was finished. Six fixes from a separate review came after that, and the numbers did not change. December 2026, version 0.2.0. Later versions are not in this table yet.`, '', '**Everybody gets the same patient list and the same schedule.** The other three do not read either one by themselves, so we handed them the names and numbers.', '', ...grid('PHI Guard', ours, 'same list and schedule'), '', '**Nobody gets a list.** This is where the others are better. They can find a stranger. PHI Guard without a list hides no names.', '', ...grid('PHI Guard', bare, 'as it comes'), '', `The schedule matters. For a patient who is not coming in today, PHI Guard hides a first or last name alone ${T['PHI Guard, live list']['one name alone']}% of the time, and all three of the others do better.`].join('\n');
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
