#!/usr/bin/env node
// PHI Guard's commands. Everything runs on this computer.
'use strict';
const fs = require('fs'),
  os = require('os'),
  path = require('path');
const { spawn } = require('child_process');
const { createChatGateway } = require('./proxy.js');
const { createMasker } = require('./mask.js');
const { openHelper, addHelper } = require('./helper.js');
const HELPER_HOME = () => path.join(os.homedir(), '.phi-guard', 'helper');
const { readList, watchList } = require('./list.js');

const HELP = `PHI Guard keeps the patients on your list out of your AI chats.

  phi-guard demo                          see it work on an invented note (sends nothing)
  phi-guard check note.txt                show a file the way the AI would see it (sends nothing)
  phi-guard claude                        open Claude Code with the guard in between
  phi-guard helper add                    get the helper: a small AI model on this computer that spots people
                                          who are not on your list (--no-helper leaves it out)
  phi-guard serve --upstream <address>    run only the guard, for another tool

  --list patients.csv    your patient list: a spreadsheet export with first and last names.
                         Left out, it uses PHI_GUARD_LIST or ~/.phi-guard/patients.csv if there is one.
  --today today.csv      today's schedule, with the patients' names. For them a first name alone is hidden
                         from the first message. Left out, it uses ~/.phi-guard/today.csv if there is one.

Everything after "phi-guard claude" that is not --list or --today goes to Claude Code as you typed it.`;

class Stop extends Error {}
const say = (m) => process.stderr.write(m + '\n');
function takeOption(args, name) {
  const i = args.findIndex((a) => a === name || a.startsWith(name + '='));
  if (i < 0) return undefined;
  if (args[i] !== name) return args.splice(i, 1)[0].slice(name.length + 1);
  const v = args.splice(i, 2)[1];
  if (v === undefined) throw new Stop(name + ' needs a value after it.');
  return v;
}
function openList(args) {
  const asked = takeOption(args, '--list') || process.env.PHI_GUARD_LIST,
    usual = path.join(os.homedir(), '.phi-guard', 'patients.csv');
  const file = asked || (fs.existsSync(usual) ? usual : undefined);
  const usualDay = path.join(os.homedir(), '.phi-guard', 'today.csv'),
    day = takeOption(args, '--today') || process.env.PHI_GUARD_TODAY || (fs.existsSync(usualDay) ? usualDay : undefined);
  if (!file && !day) return undefined;
  let list;
  try {
    list = watchList(file && path.resolve(file), day && path.resolve(day));
  } catch (e) {
    throw new Stop(e.message);
  }
  const first = createMasker(list.first),
    listed = createMasker(list.listed),
    people = list.asked ? listed.people() : first.people();
  if (!people) throw new Stop('nobody could be read from the patient list. It needs a first and a last name for each person.');
  if (list.asked) {
    const has = listed.has(),
      names = (yes) => KINDS.filter(([k]) => k !== 'Patient' && k !== 'Person' && has.has(k) === yes).map((k) => k[2]);
    say(
      'PHI Guard read ' +
        people +
        (people === 1 ? ' person' : ' people') +
        ' from the patient list' +
        (names(true).length ? ', with ' + names(true).join(', ') : '') +
        '.' +
        (names(false).length ? ' It found no ' + names(false).join(', no ') + ' in it.' : '') +
        (list.unused ? ' ' + list.unused + ' other ' + (list.unused === 1 ? 'column was' : 'columns were') + ' not used.' : ''),
    );
  }
  if (first.skipped()) say('PHI Guard: ' + unnamed(first.skipped()));
  return list;
}
const unnamed = (n) =>
  n +
  (n === 1 ? ' row' : ' rows') +
  ' in the patient list ' +
  (n === 1 ? 'has' : 'have') +
  ' no usable first and last name, so ' +
  (n === 1 ? 'that name is' : 'those names are') +
  ' NOT covered.';
const NO_LIST_BUT_HELPER = 'No patient list. The helper looks for people by itself, and it misses some. Add your list with --list patients.csv';
const NO_LIST =
  'No patient list. Names will NOT be hidden; phone numbers, Social Security numbers, labeled birth dates and labeled ID numbers will be. Add one with --list patients.csv';
const KINDS = [
  ['Patient', 'name', 'names'],
  ['Person', 'other person', 'other people'],
  ['phone', 'phone number', 'phone numbers'],
  ['date', 'birth date', 'birth dates'],
  ['ssn', 'Social Security number', 'Social Security numbers'],
  ['id', 'ID number', 'ID numbers'],
];
const tally = (kept) =>
  KINDS.filter(([k]) => kept[k])
    .map(([k, one, many]) => kept[k] + ' ' + (kept[k] === 1 ? one : many))
    .join(', ');

// Where Claude Code would send its requests, read the way Claude Code reads it: the user's settings, then the project's. Anything that would go around the guard is refused.
function claudeAddress() {
  const home = process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'),
    env = {};
  const managed =
    { darwin: '/Library/Application Support/ClaudeCode', win32: 'C:\\Program Files\\ClaudeCode' }[process.platform] || '/etc/claude-code';
  const read = (f) => {
    if (!fs.existsSync(f)) return {};
    try {
      return JSON.parse(fs.readFileSync(f, 'utf8')).env || {};
    } catch (e) {
      throw new Stop("Claude Code's settings could not be read (" + f + '), so it is not known where the chat would go. Nothing was opened.');
    }
  };
  for (const f of [
    path.join(home, 'settings.json'),
    path.join(process.cwd(), '.claude', 'settings.json'),
    path.join(process.cwd(), '.claude', 'settings.local.json'),
  ])
    Object.assign(env, read(f));
  const fixed = read(path.join(managed, 'managed-settings.json'));
  if (fixed.ANTHROPIC_BASE_URL)
    throw new Stop("Your organization's settings decide where Claude Code connects, so the guard cannot sit in between. Nothing was opened.");
  const all = { ...process.env, ...env, ...fixed };
  for (const k of ['BEDROCK', 'VERTEX', 'FOUNDRY', 'MANTLE', 'ANTHROPIC_AWS'])
    if (/^(?:1|true|yes|on)$/i.test(all['CLAUDE_CODE_USE_' + k] || ''))
      throw new Stop(
        'Claude Code is set to use ' +
          k[0] +
          k.slice(1).toLowerCase().replace('_aws', ' on AWS') +
          ', which goes around the guard. Nothing was opened.',
      );
  return all.ANTHROPIC_BASE_URL || 'https://api.anthropic.com';
}
// The helper is used when it is there. It is never needed: without it the list works as always.
async function helperFrom(args) {
  const no = args.indexOf('--no-helper');
  if (no >= 0) args.splice(no, 1);
  const asked = takeOption(args, '--helper') || process.env.PHI_GUARD_HELPER,
    dir = asked ? path.resolve(asked) : HELPER_HOME();
  if (no >= 0 || (!asked && !fs.existsSync(path.join(dir, 'ready')))) return undefined;
  try {
    return await openHelper(dir);
  } catch (e) {
    say('PHI Guard: the helper could not be opened, so people who are not on your list are NOT covered. Try: phi-guard helper add');
  }
}
async function helper(args) {
  if (args[0] !== 'add') throw new Stop('type phi-guard helper add to download the helper.');
  say('PHI Guard: getting the helper. About 200 MB to download and 400 MB on disk, once. Nothing about your patients is sent.');
  try {
    await addHelper(HELPER_HOME(), say);
  } catch (e) {
    throw new Stop('the helper could not be added: ' + e.message);
  }
  say('PHI Guard: the helper is ready. It runs on this computer from the next chat on.');
}
function receipt(g, list) {
  const s = g.stats,
    kept = tally(g.masker.kept()),
    lines = ['', 'PHI Guard receipt'];
  if (!s.requests) lines.push('  Warning: nothing went through the guard. If you did chat, that chat was NOT guarded.');
  else {
    lines.push(
      '  ' + s.requests + (s.requests === 1 ? ' request' : ' requests') + ' went through the guard',
      '  stayed on this computer: ' + (kept || 'nothing was found to hide'),
    );
    if (s.unhelped) lines.push('  Warning: the helper stopped working in ' + s.unhelped + (s.unhelped === 1 ? ' request' : ' requests') + ', so people not on your list may have gone out');
    if (s.unread) lines.push('  Warning: ' + s.unread + ' could not be read and ' + (s.unread === 1 ? 'was' : 'were') + ' stopped here. Nothing in ' + (s.unread === 1 ? 'it' : 'them') + ' was sent');
  }
  lines.push(
    list
      ? '  patient list: ' +
          g.masker.people() +
          (g.masker.people() === 1 ? ' person' : ' people') +
          (s.updates ? ', updated ' + s.updates + (s.updates === 1 ? ' time' : ' times') + ' while you worked' : '') +
          (list.ok ? '' : '. Warning: the newest copy could not be read, so an older one was used') +
          (g.masker.skipped() ? '\n  Warning: ' + unnamed(g.masker.skipped()) : '')
      : '  ' + (g.helped ? NO_LIST_BUT_HELPER : NO_LIST),
  );
  return lines.join('\n');
}
async function claude(args) {
  const list = openList(args),
    ai = await helperFrom(args);
  if (args.some((a) => a === '--settings' || a.startsWith('--settings=')))
    throw new Stop("--settings would replace the guard's own settings, so it cannot be used here.");
  const away = args.map((a) => a.split('=')[0]).find((a) => /^--(?:cloud|environment|remote-control|bg|background)$/.test(a));
  if (away)
    throw new Stop(away + ' would run or show the chat somewhere the guard is not, or keep it going after the guard has closed. Nothing was opened.');
  const g = createChatGateway({ upstream: claudeAddress(), list, helper: ai, say, recordFile: takeOption(args, '--record') });
  await new Promise((ok, no) => {
    g.server.on('error', no);
    g.listen(0, ok);
  });
  if (!list) say('PHI Guard: ' + (ai ? NO_LIST_BUT_HELPER : NO_LIST));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phi-guard-')),
    file = path.join(dir, 'settings.json'),
    tidy = () => fs.rmSync(dir, { recursive: true, force: true });
  fs.writeFileSync(file, JSON.stringify({ env: { ANTHROPIC_BASE_URL: 'http://127.0.0.1:' + g.server.address().port } }), { mode: 0o600 });
  const child = spawn('claude', ['--settings', file, ...args], { stdio: 'inherit' });
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'])
    process.on(sig, () => {
      if (sig !== 'SIGINT') child.kill(sig);
    }); // Ctrl+C belongs to the chat
  const code = await new Promise((ok) => {
    child.on('error', (e) => {
      say(
        e.code === 'ENOENT'
          ? 'phi-guard: Claude Code is not installed, or the command "claude" cannot be found.'
          : 'phi-guard: Claude Code could not be started.',
      );
      ok(null);
    });
    child.on('exit', (c, sig) => ok(c === null ? 128 + (os.constants.signals[sig] || 1) : c));
  });
  tidy();
  if (code === null) process.exit(127); // it never opened
  say(receipt(g, list));
  process.exit(code);
}
async function serve(args) {
  const upstream = takeOption(args, '--upstream'),
    port = Number(takeOption(args, '--port') || 8787),
    list = openList(args),
    ai = await helperFrom(args);
  if (!upstream) throw new Stop('serve needs --upstream and the address of the AI service, for example --upstream https://api.anthropic.com');
  const g = createChatGateway({ upstream, list, helper: ai, say, recordFile: takeOption(args, '--record'), tag: takeOption(args, '--tag') });
  if (!list) say('PHI Guard: ' + (ai ? NO_LIST_BUT_HELPER : NO_LIST));
  g.server.on('error', (e) => {
    say('phi-guard: ' + (e.code === 'EADDRINUSE' ? 'port ' + port + ' is already in use. Pick another with --port.' : 'the guard could not start.'));
    process.exit(1);
  });
  g.listen(port, () => console.log('PHI Guard is on 127.0.0.1:' + g.server.address().port + ' -> ' + upstream));
}
async function check(args) {
  const list = openList(args),
    ai = await helperFrom(args),
    file = args[0];
  if (!file) throw new Stop('check needs a file: phi-guard check note.txt (or - to read what you pipe in)');
  let text;
  try {
    text = fs.readFileSync(file === '-' ? 0 : file, 'utf8');
  } catch (e) {
    throw new Stop('that file cannot be read: ' + file);
  }
  if (text.includes('\u0000'))
    throw new Stop('that is not a plain text file. PHI Guard reads text; it does not look inside pictures, PDFs or Word files.');
  const m = createMasker(list && list.first);
  if (ai) m.expect(new Map([[text, await ai.find(text)]]));
  process.stdout.write(m.mask(text, {}).replace(/\n?$/, '\n'));
  const kept = tally(m.kept());
  say(
    (kept ? 'Would stay on this computer: ' + kept + '.' : 'Nothing was found to hide. That does not prove there is nothing there.') +
      (list ? '' : '\n' + (ai ? NO_LIST_BUT_HELPER : NO_LIST)),
  );
}
async function main(argv) {
  const [cmd, ...args] = argv;
  if (cmd === 'claude') return claude(args);
  if (cmd === 'serve') return serve(args);
  if (cmd === 'check') return check(args);
  if (cmd === 'helper') return helper(args);
  if (cmd === 'demo') return require('./demo.js').play(process.stdout);
  if (cmd === undefined || /^(?:help|--help|-h)$/.test(cmd)) return console.log(HELP);
  if (/^(?:version|--version|-v)$/.test(cmd)) return console.log(require('./package.json').version);
  throw new Stop('there is no command called "' + cmd + '". Type phi-guard help to see them.');
}
main(process.argv.slice(2)).catch((e) => {
  say('phi-guard: ' + (e instanceof Stop ? e.message : 'something went wrong (' + (e.code || e.name) + ')'));
  process.exit(2);
});
