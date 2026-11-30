import test from 'node:test';
import assert from 'node:assert/strict';
import {archiveGroups, calendarEvent, inPeriod, monthCells, monthWindow, reportEvent, shiftMonth} from '../assets/js/uesl-community/calendar-model.mjs';

function occurrence(id, year) {
  return calendarEvent({id, title: 'Fixture gathering', series_id: 7, event_type: 'Tournament',
    starts_at_utc: year + '-11-01T06:30:00Z', ends_at_utc: year + '-11-01T07:00:00Z', timezone: 'America/Los_Angeles'});
}

test('the calendar uses the venue date and treats an event ending at midnight as finished', () => {
  const event = occurrence(1, 2026);
  assert.equal(event.startDay, '2026-10-31');
  assert.equal(event.endDay, '2026-10-31');
  assert.equal(inPeriod(event, '2026-10-31'), true);
  assert.equal(inPeriod(event, '2026-11-01'), false);
  assert.equal(monthWindow('2026-10').until, '2026-11-02T00:00:00.000Z');
});

test('month grids include leap days, pad full weeks and cross year boundaries', () => {
  assert.equal(monthCells('2028-02').length % 7, 0);
  assert.ok(monthCells('2028-02').includes('2028-02-29'));
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
});

test('a recurring series retains independent occurrence IDs and year groups, including an empty archive', () => {
  const editions = [occurrence(123, 2025), occurrence(456, 2026)];
  const names = new Map([['7', 'Regional games']]);
  assert.deepEqual(archiveGroups(editions,names).map(g => [g.year,g.series,g.events[0].id]), [
    ['2026','Regional games',456], ['2025','Regional games',123]]);
  assert.deepEqual(archiveGroups([],names),[]);
});

test('source-only reports use their published date and preserve their source URL and absence of a clock time', () => {
  const report = reportEvent({starts_on:'2024-10-19',title:'Fixture recap',source:'https://example.org/recap'});
  assert.ok(inPeriod(report,'2024-10-19'));
  assert.equal(report.startDay,report.endDay);
  assert.equal(report.starts_at_utc,'2024-10-19');
  assert.equal(report.source,'https://example.org/recap');
});
