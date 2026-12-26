// The pictures on the project page. Every stand-in shown is what the guard really produced for the invented note in demo.js.
import { createRequire } from 'node:module';
import { Layer, page, say, layout, places, chip, letters, KIND_COLOR, COLORS } from './draw.mjs';
const need = createRequire(import.meta.url), { createMasker, TOKEN_SRC } = need('../mask.js'), { story } = need('../demo.js');
const W = 320;
const frame = (h, name) => { const l = new Layer().box(0, 0, W, h, 'ground', 'line').rect(1, 12, W - 2, 1, 'line'); ['gum', 'sun', 'mint'].forEach((c, i) => l.box(6 + i * 8, 4, 5, 5, c)); return l.text(name, W - 8 - name.length * 6, 3, 'dim'); };
function rng(a) { return () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }; }

export function hero() {
  const wide = 49, x = 14, r = rng(7), note = 'Maya Brightwell, DOB 04/09/1971, called from (512) 555-0142. Member ID QX4482910. Crown on tooth 14, D2740.';
  const m = createMasker({ people: [{ first: 'Maya', last: 'Brightwell' }] }), sent = m.mask(note, {}), L = layout(sent, wide), y0 = 84 + layout(note, wide).lines * 13 + 6, H = y0 + 14 + L.lines * 14 + 4;
  const l = frame(H, 'phi-guard demo'); l.tooth(14, 20, 2).text('PHI GUARD', 62, 24, 'bone', 3).text('The night guard for your AI chats', 63, 50, 'gum');
  l.rect(x, 68, 3, 7, 'dim').text('YOU TYPE', x + 7, 68, 'dim'); say(l, note, x, 82, wide); l.rect(x, y0, 3, 7, 'gum').text('THE AI SEES', x + 7, y0, 'gum');
  // The first frame is the finished picture. Then the pixels of each detail fall out of the line you typed and settle below as its stand-in.
  const at = places(note, wide); let moving = '', css = '', k = 0;
  for (const p of L.parts) {
    const px = x + p.x * 6, py = y0 + 14 + p.y * 14; if (!p.kind) { l.text(p.s, px, py, 'bone'); continue; }
    const real = m.restore(p.s), from = note.indexOf(real), [fx, fy] = at[from], bits = Array.from({ length: 5 }, () => new Layer()), wait = (k * 0.3).toFixed(1);
    Array.from(real).forEach((ch, i) => { const q = at[from + i]; if (q) letters(ch, (a, b) => bits[Math.floor(r() * 5)].rect(x + q[0] * 6 + a, 82 + q[1] * 13 + b, 1, 1, KIND_COLOR[p.kind])); });
    const dx = px - (x + fx * 6), dy = py - (82 + fy * 13);
    bits.forEach((b, i) => { const n = `f${k}${i}`, wob = Math.round((r() - 0.5) * 26); css += `.${n}{animation-name:${n};animation-delay:${wait}s}@keyframes ${n}{0%,${54 + i}%{opacity:0;transform:none}${55 + i}%{opacity:1;transform:none}${62 + i}%{opacity:1;transform:translate(${Math.round(dx / 2) + wob}px,${Math.round(dy / 2)}px)}${69 + i}%{opacity:1;transform:translate(${dx}px,${dy}px)}${71 + i}%,100%{opacity:0;transform:translate(${dx}px,${dy}px)}}`; moving += `<g class="f ${n}">${b.svg()}</g>`; });
    moving += `<g class="c" style="animation-delay:${wait}s">${chip(new Layer(), p.s, p.kind, px, py).svg()}</g>`; k++;
  }
  css = `.f{opacity:0}@media (prefers-reduced-motion:no-preference){.f{animation:9s steps(5) infinite both}.c{animation:c 9s steps(2) infinite both}@keyframes c{0%,48%{opacity:1}52%,70%{opacity:0}74%,100%{opacity:1}}${css}}`;
  return page(W, H, 'PHI Guard, the night guard for your AI chats. You type a note about an invented patient; the AI sees stand-ins for the name, birth date, phone and member number, and the tooth and procedure code unchanged.', l.svg() + moving, css);
}

const DESK = ['MMMMMMMMMMMMMMMM', 'MKKKKKKKKKKKKKKM', 'MKGGGGKBBBKKKKKM', 'MKKKKKKKKKKKKKKM', 'MKBBBBBKBBBBKKKM', 'MKKKKKKKKKKKKKKM', 'MKBBBKTTTTKBBKKM', 'MKKKKKKKKKKKKKKM', 'MMMMMMMMMMMMMMMM', '......MMMM......', '....MMMMMMMM....'], DESK_C = { M: 'dim', K: 'ink', G: 'gum', B: 'bone', T: 'mint' };
const CLOUD = ['.......BBBBB........', '.....BBBBBBBBB......', '...BBBBBBBBBBBBB....', '..BBBBKBBBBKBBBBBB..', '.BBBBBKBBBBKBBBBBBB.', 'BBBBBBBBBBBBBBBBBBBB', 'BBBBBBBKKKKBBBBBBBBB', '.BBBBBBBBBBBBBBBBBB.', '...SSSSSSSSSSSSSS...'], CLOUD_C = { B: 'sky', K: 'ink', S: 'line' };
export function how() {
  const H = 118, l = new Layer().box(0, 0, W, H, 'ground', 'line'), m = createMasker({ people: [{ first: 'Maya', last: 'Brightwell' }] }), token = m.mask('Maya Brightwell', {}), out = 40, home = 62;
  l.box(8, 8, 158, 102, 'panel', 'line').text('YOUR COMPUTER', 16, 14, 'dim').text('THE AI SERVICE', 227, 14, 'dim');
  l.sprite(DESK, DESK_C, 16, 36, 3).text('You and', 17, 78, 'bone').text('Claude Code', 17, 89, 'bone').tooth(124, 34, 2).text('PHI Guard', 99, 78, 'bone').text('+ your list', 93, 89, 'gum').sprite(CLOUD, CLOUD_C, 251, 38, 3).text('Works with', 251, 78, 'bone').text('stand-ins', 254, 89, 'bone');
  for (const y of [out + 9, home + 9]) { for (let i = 0; i < 9; i++) l.rect(68 + i * 6, y, 3, 1, 'line'); for (let i = 0; i < 12; i++) l.rect(173 + i * 6, y, 3, 1, 'line'); }
  for (const [x, y, d] of [[119, out + 9, 1], [246, out + 9, 1], [68, home + 9, -1], [172, home + 9, -1]]) for (let i = 0; i < 3; i++) l.rect(x + i * d, y - 2 + i, 1, 5 - 2 * i, 'dim');
  const real = (y) => new Layer().text('Maya', 82, y, 'bone').svg(), tag = (y) => chip(new Layer(), token, 'Patient', 171, y).svg();
  const move = [[real(out), 1], [tag(out), 2], [tag(home), 3], [real(home), 4]].map(([g, i]) => `<g class="s s${i}">${g}</g>`).join('');
  const show = (i) => { const a = 48 + i * 10; return `.s${i}{animation-name:s${i}}@keyframes s${i}{0%,44%{opacity:1;transform:none}48%{opacity:0;transform:none}49%,${a}%{opacity:0;transform:translateX(${i < 3 ? -8 : 8}px)}${a + 6}%,100%{opacity:1;transform:none}}`; };
  const css = `@media (prefers-reduced-motion:no-preference){.s{animation:7s steps(4) infinite both}${[1, 2, 3, 4].map(show).join('')}}`;
  return page(W, H, 'On your computer, PHI Guard stands between Claude Code and the AI service. The name Maya leaves as the stand-in [[Patient-1]] and comes back as Maya.', l.svg() + move, css);
}

export function live() {
  const s = story(), H = 118, l = new Layer().box(0, 0, W, H, 'ground', 'line');
  l.box(10, 12, 104, 94, 'bone', 'shade').rect(44, 9, 36, 7, 'gumdeep').rect(50, 7, 24, 4, 'gum').text('patients.csv', 20, 23, 'gumdeep').rect(18, 33, 88, 1, 'shade');
  ['Ines Vantreight', 'Maya Brightwell', 'Omar Testwick'].forEach((n, i) => l.text(n, 18, 39 + i * 13, 'ink')); l.box(15, 76, 94, 12, 'sun').text('Theo Larkspur', 18, 78, 'ink').text('new', 88, 92, 'gumdeep');
  const x = 128, row = (y, t, c, head, body) => { l.rect(x, y, 3, 7, c).text(t, x + 7, y, c).text(head, x + 7 + (t.length + 1) * 6, y, 'dim'); say(l, body, x + 7, y + 13, 30); };
  row(14, '8:59', 'dim', 'not on the list yet', s.before); row(48, '9:00', 'sun', 'you save the list', '+ Theo Larkspur'); row(82, '9:00', 'mint', 'your very next message', s.after);
  return page(W, H, 'A new patient, Theo Larkspur, is added to the list at 9:00. The very next message leaves with a stand-in instead of the name.', l.svg());
}

export function results(rows, note) {
  const H = 30 + rows.reduce((h, g) => h + 18 + g.bars.length * 12, 0) + 16, l = new Layer().box(0, 0, W, H, 'ground', 'line'); l.text(note.title, 12, 10, 'bone');
  let y = 28;
  rows.forEach((g) => { l.text(g.name, 12, y, 'sun').text(g.better, W - 12 - g.better.length * 6, y, 'dim');
    g.bars.forEach(([who, v], i) => { const by = y + 12 + i * 12, x = 128, full = 150, n = Math.round((v / 100) * full), c = who.startsWith('PHI Guard') ? 'gum' : 'sky'; l.text(who, 12, by, 'bone').rect(x, by, full, 7, 'panel'); for (let k = 0; k < n; k += 3) l.rect(x + k, by, Math.min(2, n - k), 7, c); if (v > 0 && n === 0) l.rect(x, by, 1, 7, c); const t = v.toFixed(v >= 99.95 || v === 0 ? 0 : 1) + '%'; l.text(t, x + full + 5, by, 'bone'); });   y += 18 + g.bars.length * 12; });
  l.text(note.foot, 12, H - 13, 'dim');
  return page(W, H, note.alt, l.svg());
}
// The scoreboard, from bench/results.json: every tool with the same list and schedule. It shows the row where another tool does better too.
export function scoreboard(R) {
  const T = R.tools, who = [['PHI Guard', "PHI Guard, live list and today's schedule"], ['PHI Guard + helper', "PHI Guard + helper, live list and today's schedule"], ['OpenAI', 'OpenAI Privacy Filter, same list and schedule'], ['OpenMed', 'OpenMed, same list and schedule'], ['Presidio', 'Presidio, same list and schedule']], bars = (k) => who.map(([n, t]) => [n, T[t][k]]);
  const rows = [{ name: 'Full names hidden', better: 'more is better', bars: bars('full name') }, { name: 'First or last name alone', better: 'more is better', bars: bars('one name alone') }, { name: 'Hidden by mistake', better: 'less is better', bars: bars('hidden by mistake') }];
  return results(rows, { title: `${R.texts} invented texts. Same list and schedule for all`, foot: 'December 2026. Run it yourself: npm run bench', alt: 'Bar chart. ' + rows.map((r) => r.name + ': ' + r.bars.map(([n, v]) => `${n} ${v}%`).join(', ')).join('. ') + '.' });
}
export function social() {
  const l = new Layer().rect(0, 0, 320, 160, 'ground'), m = createMasker({ people: [{ first: 'Maya', last: 'Brightwell' }] });
  l.tooth(20, 34, 4).text('PHI', 108, 16, 'bone', 5).text('GUARD', 108, 56, 'bone', 5);
  l.text('Keeps the patients on your list', 109, 101, 'gum').text('out of your AI chats.', 109, 113, 'gum'); say(l, m.mask('Maya Brightwell needs a crown.', {}), 109, 134, 40);
  return page(320, 160, 'PHI Guard', l.svg());
}
