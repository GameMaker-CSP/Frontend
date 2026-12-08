const weekdays = 7;
const dayMs = 86_400_000;
export const monthIsValid = value => /^(?:19\d{2}|[2-9]\d{3})-(?:0[1-9]|1[0-2])$/.test(value) && value < '9999-01';
const utcDate = key => new Date(key + 'T00:00:00Z');
const isoDay = date => date.toISOString().slice(0, 10);
const formatters = new Map();

export function localDay(instant, zone = 'America/Los_Angeles') {
  if (!formatters.has(zone)) formatters.set(zone, new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'
  }));
  return formatters.get(zone).format(new Date(instant));
}

export function shiftMonth(month, delta) {
  const date = utcDate(month + '-01');
  date.setUTCMonth(date.getUTCMonth() + delta);
  return isoDay(date).slice(0, 7);
}

export function monthCells(month) {
  const first = utcDate(month + '-01');
  const end = utcDate(shiftMonth(month, 1) + '-01');
  const cells = Array(first.getUTCDay()).fill('');
  for (let day = first.getTime(); day < end.getTime(); day += dayMs) cells.push(isoDay(new Date(day)));
  while (cells.length % weekdays) cells.push('');
  return cells;
}

export function monthWindow(month) {
  // Fetch the boundary days too: venues can sit on either side of UTC midnight.
  const first = utcDate(month + '-01').getTime();
  const end = utcDate(shiftMonth(month, 1) + '-01').getTime();
  return {from: new Date(first - dayMs).toISOString(), until: new Date(end + dayMs).toISOString()};
}

export function calendarEvent(event) {
  return {...event, startDay: localDay(event.starts_at_utc, event.timezone),
    endDay: localDay(Date.parse(event.ends_at_utc) - 1, event.timezone)};
}

export function reportEvent(report) {
  // Official recaps often have a confirmed day but no published start time.
  return {...report, startDay: report.starts_on, endDay: report.ends_on || report.starts_on,
    starts_at_utc: report.starts_at_utc || report.starts_on, state: 'published'};
}

export function inPeriod(event, start, end = start) {
  return event.startDay <= end && event.endDay >= start;
}

export function archiveGroups(events, names) {
  const groups = new Map();
  for (const event of [...events].sort((a,b) => b.starts_at_utc.localeCompare(a.starts_at_utc) || String(a.id).localeCompare(String(b.id)))) {
    const year = event.startDay.slice(0,4);
    const series = names.get(String(event.series_id)) || event.event_type;
    const key = JSON.stringify([year, series, event.series_id]);
    if (!groups.has(key)) groups.set(key, {year, series, events: []});
    groups.get(key).events.push(event);
  }
  return [...groups.values()];
}

export function nextGatherings(live, limit, days = 14) {
  const reports = JSON.parse(document.getElementById('published-event-reports')?.textContent || '[]');
  const now = Date.now();
  const end = now + days * 86400000;
  // Cancelled live records stay in until duplicates are removed, so they also hide their file copy.
  const rows = [...reports.filter(row => row.ends_at_utc).map(reportEvent),
    ...live.filter(row => ['published', 'cancelled'].includes(row.state)).map(calendarEvent)];
  return buildEventList(rows, now, 'full')
    .filter(row => !row.cancelled)
    .filter(row => Date.parse(row.ends_at_utc) > now && Date.parse(row.starts_at_utc) < end)
    .sort((a, b) => Date.parse(a.starts_at_utc) - Date.parse(b.starts_at_utc)).slice(0, limit);
}

// ---- Easy view -----------------------------------------------------------------------------

const PACIFIC = 'America/Los_Angeles';
const hasClockTime = event => /T\d{2}:\d{2}/.test(event.starts_at_utc || '');
// Records from the published file carry `starts_on`; records from the live API do not.
const isLive = event => event.starts_on === undefined;
const sameEventKey = event => event.startDay + '|' + event.title.trim().toLowerCase().replace(/\s+/g, ' ');

export function daysBetween(fromDay, toDay) {
  return Math.round((Date.parse(toDay + 'T00:00:00Z') - Date.parse(fromDay + 'T00:00:00Z')) / dayMs);
}

// "Today at 6:30 PM", "Tomorrow at 6:30 PM", "Friday, December 11 at 6:30 PM · in 3 days".
export function plainDate(event, today) {
  const zone = event.timezone || PACIFIC;
  const away = daysBetween(localDay(today, PACIFIC), event.startDay);
  const day = new Intl.DateTimeFormat('en-US', {weekday: 'long', month: 'long', day: 'numeric',
    year: away < 0 || away > 300 ? 'numeric' : undefined, timeZone: 'UTC'}).format(new Date(event.startDay + 'T12:00:00Z'));
  const time = hasClockTime(event)
    ? ' at ' + new Intl.DateTimeFormat('en-US', {hour: 'numeric', minute: '2-digit', timeZone: zone}).format(new Date(event.starts_at_utc))
    : '';
  if (away === 0) return 'Today' + time;
  if (away === 1) return 'Tomorrow' + time;
  if (away > 1) return day + time + ` · in ${away} days`;
  return day + ' · this already happened';
}

// The CPT procedure: one clean, sorted list of events for a view.
// events: published file records and live records together. today: the current time.
// view: 'easy' returns at most 3 upcoming events that are not cancelled; 'full' returns every event.
export function buildEventList(events, today, view) {
  const todayKey = localDay(today, PACIFIC);
  const kept = [];
  for (const event of events) {
    const match = kept.findIndex(other => sameEventKey(other) === sameEventKey(event));
    if (match === -1) kept.push(event);
    else if (isLive(event)) kept[match] = event; // Staff edits in the live record replace the file copy.
  }
  const result = [];
  for (const event of kept) {
    const over = event.endDay < todayKey;
    const cancelled = event.state === 'cancelled';
    if (view === 'easy' && (over || cancelled)) continue;
    result.push({...event, over, cancelled, when: plainDate(event, today)});
  }
  result.sort((a, b) => a.startDay.localeCompare(b.startDay) ||
    String(a.starts_at_utc).localeCompare(String(b.starts_at_utc)));
  return view === 'easy' ? result.slice(0, 3) : result;
}

// "Add to my calendar": an .ics file that Google, Apple and Outlook calendars can open.
const icsText = value => String(value || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
const icsTime = value => new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

export function eventCalendarFile(event, now = Date.now()) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//UESL//Easy view//EN', 'BEGIN:VEVENT',
    `UID:uesl-${event.id}@ueslgame.opencodingsociety.com`, `DTSTAMP:${icsTime(now)}`];
  if (hasClockTime(event)) {
    lines.push(`DTSTART:${icsTime(event.starts_at_utc)}`,
      `DTEND:${icsTime(event.ends_at_utc && hasClockTime({starts_at_utc: event.ends_at_utc}) ? event.ends_at_utc : Date.parse(event.starts_at_utc) + 2 * 3600000)}`);
  } else {
    const next = new Date(Date.parse(event.endDay + 'T00:00:00Z') + dayMs).toISOString().slice(0, 10);
    lines.push(`DTSTART;VALUE=DATE:${event.startDay.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${next.replace(/-/g, '')}`);
  }
  lines.push(`SUMMARY:${icsText(event.title)}`, `LOCATION:${icsText(event.location)}`);
  if (event.description) lines.push(`DESCRIPTION:${icsText(event.description)}`);
  if (event.source) lines.push(`URL:${event.source}`);
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
