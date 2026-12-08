import test from 'node:test';
import assert from 'node:assert/strict';
import {buildEventList, calendarEvent, eventCalendarFile, plainDate, reportEvent} from '../assets/js/uesl-community/calendar-model.mjs';

// 10:00 AM Pacific on Tuesday, December 8, 2026.
const now = Date.parse('2026-12-08T18:00:00Z');

const fileEvent = (id, title, day, extra = {}) => reportEvent({id, title, starts_on: day, location: 'Poway',
  source: 'https://example.org/' + id, ...extra});
const liveEvent = (id, title, start, end, extra = {}) => calendarEvent({id, title, location: 'Live venue',
  timezone: 'America/Los_Angeles', starts_at_utc: start, ends_at_utc: end, state: 'published', ...extra});

const party = fileEvent('party', 'Holiday party', '2026-12-11', {starts_at_utc: '2026-12-11T18:30:00-08:00',
  ends_at_utc: '2026-12-11T20:00:00-08:00', timezone: 'America/Los_Angeles'});

test('the same event from the file and the database shows once, using the database copy', () => {
  const live = liveEvent(7, 'Holiday  Party', '2026-12-12T02:30:00Z', '2026-12-12T04:00:00Z', {location: 'Moved venue'});
  for (const order of [[party, live], [live, party]]) {
    const list = buildEventList(order, now, 'full');
    assert.equal(list.length, 1);
    assert.equal(list[0].location, 'Moved venue');
  }
});

test('two different events with the same title on different days are both kept', () => {
  const second = fileEvent('party-2', 'Holiday party', '2026-12-18');
  assert.equal(buildEventList([party, second], now, 'full').length, 2);
});

test('easy view keeps at most 3 upcoming events and leaves out past and cancelled ones', () => {
  const events = [
    fileEvent('old', 'Last year', '2025-12-12'),
    liveEvent(1, 'Cancelled game night', '2026-12-10T02:00:00Z', '2026-12-10T04:00:00Z', {state: 'cancelled'}),
    party,
    fileEvent('a', 'Arena day', '2026-12-20'),
    fileEvent('b', 'Bowling', '2027-01-05'),
    fileEvent('c', 'Card games', '2027-01-09'),
  ];
  const easy = buildEventList(events, now, 'easy');
  assert.deepEqual(easy.map(e => e.title), ['Holiday party', 'Arena day', 'Bowling']);
  const full = buildEventList(events, now, 'full');
  assert.equal(full.length, 6);
  assert.equal(full.find(e => e.title === 'Cancelled game night').cancelled, true);
  assert.equal(full[0].over, true);
});

test('an empty list gives an empty result in both views', () => {
  assert.deepEqual(buildEventList([], now, 'easy'), []);
  assert.deepEqual(buildEventList([], now, 'full'), []);
});

test('dates are written in plain words, counted in Pacific time', () => {
  assert.equal(plainDate(party, now), 'Friday, December 11 at 6:30 PM · in 3 days');
  const tonight = liveEvent(2, 'Tonight', '2026-12-09T02:00:00Z', '2026-12-09T04:00:00Z');
  assert.equal(plainDate(tonight, now), 'Today at 6:00 PM');
  assert.equal(plainDate(tonight, Date.parse('2026-12-08T07:59:00Z')), 'Tomorrow at 6:00 PM'); // 11:59 PM Monday
  assert.equal(plainDate(fileEvent('d', 'No time', '2026-12-20'), now), 'Sunday, December 20 · in 12 days');
  assert.equal(plainDate(fileEvent('e', 'Past', '2024-10-19'), now), 'Saturday, October 19, 2024 · this already happened');
});

test('the calendar file has the right times and escapes text', () => {
  const file = eventCalendarFile({...party, title: 'Party; games, and fun'}, now);
  assert.match(file, /DTSTART:20261212T023000Z\r\n/);
  assert.match(file, /DTEND:20261212T040000Z\r\n/);
  assert.match(file, /SUMMARY:Party\\; games\\, and fun\r\n/);
  assert.match(file, /^BEGIN:VCALENDAR\r\n[\s\S]*END:VCALENDAR\r\n$/);
  const allDay = eventCalendarFile(fileEvent('f', 'All day', '2026-12-20'), now);
  assert.match(allDay, /DTSTART;VALUE=DATE:20261220\r\nDTEND;VALUE=DATE:20261221\r\n/);
});
