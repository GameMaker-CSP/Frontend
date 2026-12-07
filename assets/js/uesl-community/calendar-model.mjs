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
  return [...reports.filter(row => row.ends_at_utc), ...live.filter(row => row.state === 'published')]
    .filter(row => Date.parse(row.ends_at_utc) > now && Date.parse(row.starts_at_utc) < end)
    .sort((a, b) => Date.parse(a.starts_at_utc) - Date.parse(b.starts_at_utc)).slice(0, limit);
}
