
// The page itself: every keystroke runs the guard above on the whole note, from the start.
const $ = (id) => document.getElementById(id);
const KINDS = { Patient: ['name', 'names'], phone: ['phone number', 'phone numbers'], date: ['birth date', 'birth dates'], ssn: ['Social Security number', 'Social Security numbers'], id: ['ID number', 'ID numbers'] };
function show() {
  const people = $('list').value.split('\n').map((name) => ({ name: name.trim() })).filter((p) => p.name);
  const guard = createMasker({ people });
  const sent = readNote(guard);
  const box = $('sees');
  box.textContent = '';
  let done = 0;
  for (const x of sent.matchAll(TOKEN_G)) {
    box.append(sent.slice(done, x.index));
    const m = document.createElement('mark');
    m.className = x[0].match(/[A-Za-z]+/)[0];
    m.textContent = x[0];
    box.append(m);
    done = x.index + x[0].length;
  }
  box.append(sent.slice(done));
  const kept = Object.entries(guard.kept()).filter(([k]) => KINDS[k]).map(([k, n]) => n + ' ' + KINDS[k][n === 1 ? 0 : 1]);
  $('kept').textContent = kept.length ? 'Would stay on this computer: ' + kept.join(', ') + '.' : 'Nothing found to hide.';
}
// A person can be named in full only at the end of a note, so the note is read again when the guard learned something from it.
function readNote(guard) {
  let sent = '';
  for (let i = 0, before = -1; i < 3 && guard.learned() !== before; i++) {
    before = guard.learned();
    sent = guard.mask($('note').value, {});
  }
  return sent;
}
$('note').addEventListener('input', show);
$('list').addEventListener('input', show);
$('add').addEventListener('click', () => {
  if (!/Theo Larkspur/.test($('list').value)) $('list').value = $('list').value.replace(/\s*$/, '\nTheo Larkspur');
  show();
});
show();
