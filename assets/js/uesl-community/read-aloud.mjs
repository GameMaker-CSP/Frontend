// One-tap "Read to me" button. It uses the voice, speed and volume the visitor saved in Profile,
// so nobody has to select text first. Only one button reads at a time.

let active = null;

function reset(button) {
  button.textContent = button.dataset.label;
  button.setAttribute('aria-pressed', 'false');
  if (active === button) active = null;
}

function stop() {
  if (window.SitePreferences?.stopSpeaking) window.SitePreferences.stopSpeaking();
  else if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (active) reset(active);
}

function say(text) {
  if (window.SitePreferences?.speak) return window.SitePreferences.speak(text);
  if (!('speechSynthesis' in window)) return null;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  speechSynthesis.speak(utterance);
  return utterance;
}

export function readAloudButton(getText, label = '🔊 Read to me', className = 'ocs__btn') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.dataset.label = label;
  button.textContent = label;
  button.setAttribute('aria-pressed', 'false');
  if (!('speechSynthesis' in window)) {
    button.disabled = true;
    button.title = 'This browser cannot read out loud.';
    return button;
  }
  button.addEventListener('click', () => {
    if (active === button) { stop(); return; }
    stop();
    const utterance = say(getText());
    if (!utterance) return;
    active = button;
    button.textContent = '⏹ Stop';
    button.setAttribute('aria-pressed', 'true');
    const done = () => { if (active === button) reset(button); };
    utterance.addEventListener('end', done);
    utterance.addEventListener('error', done);
  });
  return button;
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', stop);
