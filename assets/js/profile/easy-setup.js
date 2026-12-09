// "Make the site easier": three one-tap switches for the settings that help our users most.
// Each is saved on this device, the same places the Events page, the reading toolkit and
// Read to me already look.
import { EASY_SETUP, SLOW_VOICE, easySetupState } from './profile-model.js';
import { restoreSpeechOptions } from './portfolio-accessibility.js';

const status = document.getElementById('easy-setup-status');
const readJSON = key => { try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { return {}; } };

function state() {
    let eventsView = null;
    try { eventsView = localStorage.getItem('uesl-events-view'); } catch { /* Private browsing can block storage. */ }
    return easySetupState({ eventsView, toolkit: readJSON('uesl_toolkit'),
        speechRate: window.SitePreferences?.getTTSSettings().rate ?? 1 });
}

function show() {
    const now = state();
    for (const { id } of EASY_SETUP) {
        const button = document.getElementById(id);
        if (!button) continue;
        button.setAttribute('aria-pressed', String(now[id]));
        button.classList.toggle('fill', now[id]);
    }
}

const change = {
    'easy-setup-events': on => { try { localStorage.setItem('uesl-events-view', on ? 'easy' : 'events'); } catch { /* Not saved. */ } },
    'easy-setup-speak': on => document.dispatchEvent(new CustomEvent('uesl:reading-preferences', { detail: { speakOnFocus: on } })),
    'easy-setup-slow': on => {
        const { voice, pitch, volume } = window.SitePreferences.getTTSSettings();
        restoreSpeechOptions({ ttsVoice: voice, ttsRate: on ? SLOW_VOICE : 1, ttsPitch: pitch, ttsVolume: volume });
    },
};

for (const item of EASY_SETUP) {
    const button = document.getElementById(item.id);
    if (!button) continue;
    if (item.id !== 'easy-setup-events' && !('speechSynthesis' in window)) {
        button.disabled = true;
        button.title = 'This browser cannot read out loud.';
    }
    button.addEventListener('click', () => {
        const on = !state()[item.id];
        change[item.id](on);
        show();
        status.textContent = on ? item.on : item.off;
    });
}
document.getElementById('pref-tts-rate')?.addEventListener('input', show);
document.getElementById('toolkit-revert')?.addEventListener('click', () => setTimeout(show));
show();
