import assert from 'node:assert/strict';
import test from 'node:test';
import { EASY_SETUP, SLOW_VOICE, easySetupState, voiceLabel } from '../assets/js/profile/profile-model.js';

test('read-aloud sliders use plain words, not bare numbers', () => {
    assert.equal(voiceLabel('rate', 0.6), 'Very slow (0.6×)');
    assert.equal(voiceLabel('rate', 0.8), 'Slow (0.8×)');
    assert.equal(voiceLabel('rate', '1'), 'Normal (1×)');
    assert.equal(voiceLabel('rate', 1.8), 'Very fast (1.8×)');
    assert.equal(voiceLabel('pitch', 1.4), 'Higher (1.4×)');
    assert.equal(voiceLabel('volume', 0.5), '50%');
});

test('the easy setup switches read what the site already saved', () => {
    const off = easySetupState({ eventsView: null });
    assert.deepEqual(Object.values(off), [false, false, false]);
    const on = easySetupState({ eventsView: 'easy', toolkit: { speakOnFocus: true }, speechRate: SLOW_VOICE });
    assert.deepEqual(Object.keys(on), EASY_SETUP.map(item => item.id));
    assert.deepEqual(Object.values(on), [true, true, true]);
    assert.equal(easySetupState({ eventsView: 'calendar' })['easy-setup-events'], false);
});

test('every switch says in plain words what changed', () => {
    for (const item of EASY_SETUP) {
        assert.match(item.on, /\.$/);
        assert.match(item.off, /\.$/);
        assert.notEqual(item.on, item.off);
    }
});
