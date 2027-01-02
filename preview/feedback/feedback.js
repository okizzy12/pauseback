// The form for problems and ideas. The extension opens it with what kind it is, its
// version and the kind of computer, and the page says so before anything is sent.
const form = document.getElementById('feedback'), sent = document.getElementById('sent'), error = document.getElementById('form-error');
const asked = new URLSearchParams(location.search);
const version = /^\d+(\.\d+){1,3}$/.test(asked.get('version') ?? '') ? asked.get('version') : '';
const computer = { macos: 'Mac', windows: 'Windows' }[asked.get('on')] ?? '';
const WORDS = {
  problem: ['What went wrong?', 'If you can, say which site or app it was and what you expected.'],
  idea: ['What would you like?', 'Tell us what it would help you do.']
};
function words() {
  const [label, help] = WORDS[form.elements.kind.value];
  document.getElementById('message-label').textContent = label;
  document.getElementById('message-help').textContent = help;
}
if (asked.get('kind') === 'idea') form.elements.kind.value = 'idea';
words();
for (const option of form.elements.kind) option.addEventListener('change', words);
if (version || computer) {
  const along = document.getElementById('along');
  along.textContent = `Also sent: ${[version && `Pauseback ${version}`, computer].filter(Boolean).join(', ')}.`;
  along.hidden = false;
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  const button = form.querySelector('[type=submit]'), { kind, message, contact, website } = form.elements;
  error.textContent = '';
  if (message.value.trim().length < 3) { error.textContent = 'Write a few words first.'; message.focus(); return; }
  if (contact.value && !contact.checkValidity()) { error.textContent = 'That email doesn’t look right.'; contact.focus(); return; }
  button.disabled = true; button.textContent = 'Sending…';
  try {
    const answer = await fetch('/api/feedback', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kind: kind.value, message: message.value, contact: contact.value, website: website.value, version, computer })
    });
    if (!answer.ok) throw new Error(String(answer.status));
    document.getElementById('sent-detail').textContent = contact.value ? 'We’ll write back if we have a question or an answer.' : '';
    form.hidden = true; sent.hidden = false; message.value = '';
    sent.querySelector('h2').focus();
  } catch {
    error.textContent = 'That didn’t send. Your text is still here, so try again in a moment.';
  } finally { button.disabled = false; button.textContent = 'Send'; }
});
document.getElementById('another').addEventListener('click', () => { sent.hidden = true; form.hidden = false; form.elements.message.focus(); });
