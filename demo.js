// phi-guard demo: the real guard at work on an invented note. Nothing is sent anywhere.
'use strict';
const { createMasker, TOKEN_SRC } = require('./mask.js');
const { letters, COLORS, KIND_COLOR, TOOTH, TOOTH_COLOR } = require('./pixels.js');

const NOTE =
  'Maya Brightwell, DOB 04/09/1971, called from (512) 555-0142. Member ID QX4482910. Crown on tooth 14, D2740, $1,240. Draft her appeal letter.';
const LIST = [{ first: 'Maya', last: 'Brightwell', dob: '1971-04-09', phones: ['5125550142'] }],
  NEW = { first: 'Theo', last: 'Larkspur' };
// Every line below comes out of the guard itself. Only the AI's reply is made up.
function story() {
  const m = createMasker({ people: LIST }),
    sent = m.mask(NOTE, {}),
    who = sent.match(/\[\[Patient-\d+\]\]/)[0];
  const reply = 'Dear reviewer, ' + who + ' needs a crown on tooth 14 (D2740).',
    walkIn = 'Theo Larkspur just checked in.',
    before = m.mask(walkIn, {});
  m.update({ people: [NEW] });
  const stranger = 'Her neighbor Pat Newcomb drove her.';
  return {
    note: NOTE,
    sent,
    reply,
    shown: m.restore(reply),
    walkIn,
    before,
    after: m.mask(walkIn, {}),
    stranger,
    strangerSent: m.mask(stranger, {}),
  };
}
function plain(s) {
  return [
    'PHI GUARD',
    'the night guard for your AI chats',
    '',
    'YOU TYPE',
    '  ' + s.note,
    '',
    'THE AI SEES',
    '  ' + s.sent,
    '',
    'THE AI ANSWERS',
    '  ' + s.reply,
    '',
    'YOU SEE',
    '  ' + s.shown,
    '',
    'A NEW PATIENT CHECKS IN',
    '  not on the list yet:   ' + s.before,
    '  list saved, next line: ' + s.after,
    '',
    'WHAT IT WILL MISS',
    '  ' + s.strangerSent,
    '  Pat is not on the list, so the name goes out. The list is what makes it work.',
    '',
    "Everyone here is invented, and so is the AI's answer. The swaps are real. Nothing was sent.",
  ].join('\n');
}
const near = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => Math.round((parseInt(hex.slice(i, i + 2), 16) / 255) * 5));
  return 16 + 36 * r + 6 * g + b;
};
const R = '\u001b[0m',
  fg = (c) => '\u001b[38;5;' + near(COLORS[c]) + 'm',
  bg = (c) => '\u001b[48;5;' + near(COLORS[c]) + 'm';
// Two pixels fit in one character: the upper half and the lower half.
function blocks(w, h, at) {
  const out = [];
  for (let y = 0; y < h; y += 2) {
    let l = '';
    for (let x = 0; x < w; x++) {
      const a = at(x, y),
        b = at(x, y + 1);
      l += !a && !b ? ' ' : a && b ? fg(a) + bg(b) + '\u2580' + R : a ? fg(a) + '\u2580' + R : fg(b) + '\u2584' + R;
    }
    out.push(l);
  }
  return out;
}
function wrap(text, width) {
  const out = [''];
  for (const w of text.match(new RegExp(TOKEN_SRC + '\\S*|\\S+', 'g'))) {
    if ((out[out.length - 1] + ' ' + w).trim().length > width) out.push('');
    out[out.length - 1] = (out[out.length - 1] + ' ' + w).trim();
  }
  return out;
}
const paint = (line) =>
  line.replace(new RegExp(TOKEN_SRC, 'g'), (t) => {
    const c = KIND_COLOR[t.match(/[A-Za-z]+/)[0]];
    return bg(c) + fg('ink') + t + R + fg('bone');
  });
async function play(out) {
  const s = story();
  if (!out.isTTY || process.env.NO_COLOR || (out.columns || 80) < 72) {
    out.write(plain(s) + '\n');
    return;
  }
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)),
    width = Math.min(out.columns - 6, 84),
    show = () => out.write('\u001b[?25h' + R);
  process.on('exit', show);
  process.on('SIGINT', () => process.exit(130));
  out.write('\u001b[?25l\n');
  const word = new Set();
  letters('PHI GUARD', (x, y) => word.add(x + ',' + y));
  const tooth = blocks(18, 18, (x, y) => TOOTH_COLOR[(TOOTH[y] || '')[x]]),
    name = blocks(54, 8, (x, y) => (word.has(x + ',' + y) ? 'bone' : null));
  tooth.forEach((l, i) =>
    out.write('  ' + l + '   ' + (i >= 2 && i < 6 ? name[i - 2] : i === 7 ? fg('gum') + 'the night guard for your AI chats' + R : '') + '\n'),
  );
  await wait(900);
  const title = (t, c) => out.write('\n  ' + fg(c) + '\u25a0 ' + t + R + '\n');
  const type = async (t) => {
    for (const l of wrap(t, width)) {
      out.write('  ' + fg('bone'));
      for (const ch of l) {
        out.write(ch);
        await wait(9);
      }
      out.write(R + '\n');
    }
  };
  title('YOU TYPE', 'dim');
  await type(s.note);
  await wait(700);
  title('THE AI SEES', 'gum');
  for (const l of wrap(s.sent, width)) {
    out.write('  ' + fg('bone') + paint(l) + R + '\n');
    await wait(220);
  }
  await wait(1100);
  title('THE AI ANSWERS', 'dim');
  for (const l of wrap(s.reply, width)) out.write('  ' + fg('bone') + paint(l) + R + '\n');
  await wait(900);
  title('YOU SEE', 'mint');
  await type(s.shown);
  await wait(900);
  title('A NEW PATIENT CHECKS IN', 'sun');
  out.write('  ' + fg('dim') + 'not on the list yet     ' + fg('bone') + paint(s.before) + R + '\n');
  await wait(900);
  out.write('  ' + fg('dim') + 'list saved, next line   ' + fg('bone') + paint(s.after) + R + '\n');
  await wait(900);
  title('WHAT IT WILL MISS', 'sky');
  await type(s.strangerSent);
  out.write(
    '  ' +
      fg('dim') +
      'Pat is not on the list, so the name goes out. The list is what makes it work.' +
      R +
      '\n\n  ' +
      fg('dim') +
      "Everyone here is invented, and so is the AI's answer. The swaps are real. Nothing was sent." +
      R +
      '\n\n',
  );
}
module.exports = { play, story, plain, wrap };
