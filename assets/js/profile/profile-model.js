// Pure helpers for the profile settings page (/profile).
// No DOM and no network here, so `node --test tests/profile_model.test.mjs` covers them.

// The fields the account form's Save button covers, and what saving each one does.
export const ACCOUNT_FIELDS = [
    { key: 'name', inputId: 'nameChangeInput', label: 'Full name', reloadsPage: true },
    { key: 'uid', inputId: 'uidChangeInput', label: 'User ID', signsOut: true },
    { key: 'email', inputId: 'emailChangeInput', label: 'Email' },
];

// The fields whose trimmed value differs from what the page loaded. A blank field is
// never saved, the same rule the page has always had.
export function changedFields(loaded, current, fields = ACCOUNT_FIELDS) {
    return fields.filter(field => {
        const now = String(current[field.key] ?? '').trim();
        return now !== '' && now !== String(loaded[field.key] ?? '').trim();
    });
}

// "Ada Lovelace" -> "AL", "cher" -> "C". Used for the avatar when there is no picture.
export function initialsOf(name) {
    const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '?';
    const last = words.length > 1 ? words[words.length - 1][0] : '';
    return (words[0][0] + last).toUpperCase();
}

export const PERSONA_CATEGORIES = [
    { key: 'student', label: 'Getting started', prompt: 'How would you like to begin?' },
    { key: 'social', label: 'Favorite games', prompt: 'Which kind of game would you try first?' },
    { key: 'achievement', label: 'Your goal', prompt: 'What would you most like to do here?' },
    { key: 'fantasy', label: 'Helpful options', prompt: 'What would help you most while playing or building?' },
];

export function personaTitle(persona) {
    return persona?.bio_map?.title || persona?.alias || 'Unnamed';
}

export function personaDescription(persona) {
    return persona?.bio_map?.description || '';
}

// A persona's traits, such as ["Introvert", "Analytical", "Independent"].
export function personaTraits(persona) {
    const traits = persona?.bio_map?.archetype;
    return Array.isArray(traits) ? traits.filter(trait => typeof trait === 'string' && trait.trim() !== '') : [];
}

// The first sentence of a description, for a persona card. The card's tooltip has the rest.
export function firstSentence(text) {
    const trimmed = String(text ?? '').trim();
    const match = trimmed.match(/^.+?[.!?](?=\s|$)/s);
    return match ? match[0] : trimmed;
}

// One entry per category, in display order: its options and the one the student chose (or null).
// `selected` is the Flask shape: { student: { persona_id: 1 }, ... }.
export function personaSections(allPersonas, selected) {
    return PERSONA_CATEGORIES.map(category => {
        const options = allPersonas.filter(persona => persona.category === category.key);
        const chosenId = selected?.[category.key]?.persona_id;
        const chosen = options.find(persona => persona.id === chosenId) ?? null;
        return { ...category, options, chosen };
    });
}

// The setup checklist at the top of the page. A value of null means that part hasn't loaded yet.
// Face ID and GitHub are saved in Spring, so a Flask-only site (springEnabled false) leaves them out.
export function setupSteps({ classes = null, personaCount = null, faceRegistered = null, gistConnected = null },
    { springEnabled = true } = {}) {
    const loading = 'Checking…';
    const steps = [
        {
            key: 'classes', label: 'Classes', href: '#classes', done: classes ? classes.length > 0 : null,
            value: classes === null ? loading : (classes.length ? classes.join(' · ') : 'None yet'),
        },
        {
            key: 'persona', label: 'Persona', href: '#persona', done: personaCount === null ? null : personaCount === PERSONA_CATEGORIES.length,
            value: personaCount === null ? loading : `${personaCount} of ${PERSONA_CATEGORIES.length}`,
        },
        {
            key: 'face', label: 'Face ID', href: '#face-id', done: faceRegistered, needsSpring: true,
            value: faceRegistered === null ? loading : (faceRegistered ? 'Registered' : 'Not set'),
        },
        {
            key: 'github', label: 'GitHub', href: '#github', done: gistConnected, needsSpring: true,
            value: gistConnected === null ? loading : (gistConnected ? 'Connected' : 'Not linked'),
        },
    ];
    return springEnabled ? steps : steps.filter(step => !step.needsSpring);
}

// Plain words for the read-aloud sliders, so nobody has to know what "0.8" means.
// voiceLabel('rate', 0.8) -> "Slow (0.8×)", voiceLabel('volume', 0.5) -> "50%".
export function voiceLabel(key, value) {
    const number = Number(value);
    if (key === 'volume') return `${Math.round(number * 100)}%`;
    const words = key === 'rate'
        ? (number < 0.75 ? 'Very slow' : number < 0.95 ? 'Slow' : number <= 1.05 ? 'Normal' : number <= 1.5 ? 'Fast' : 'Very fast')
        : (number < 0.95 ? 'Lower' : number <= 1.05 ? 'Normal' : 'Higher');
    return `${words} (${number}×)`;
}

// The one-tap "Make the site easier" switches on the profile page. Each one is stored on
// this device: `isOn` reads the saved values and `turn` returns the values to save.
export const SLOW_VOICE = 0.8;
export const EASY_SETUP = [
    { id: 'easy-setup-events', label: '⭐ Open Events in Easy View',
      on: 'The Events page will open in Easy View.', off: 'The Events page will open in Event View.' },
    { id: 'easy-setup-speak', label: '🔊 Read buttons and links out loud',
      on: 'Buttons and links will be read out loud when you point at them or move to them with the keyboard.',
      off: 'Buttons and links will not be read out loud.' },
    { id: 'easy-setup-slow', label: '🐢 Slower reading voice',
      on: 'Read to me will use a slower voice.', off: 'Read to me will use a normal speed.' },
];
export function easySetupState({ eventsView, toolkit = {}, speechRate = 1 }) {
    return {
        'easy-setup-events': eventsView === 'easy',
        'easy-setup-speak': Boolean(toolkit.speakOnFocus),
        'easy-setup-slow': Number(speechRate) < 1,
    };
}
