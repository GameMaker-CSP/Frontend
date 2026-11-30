import {communityRequest} from './community.mjs';
import {node, eventLink, timestamp} from './event-api.mjs';
import {archiveGroups, calendarEvent, reportEvent, inPeriod, localDay, monthCells, monthIsValid, monthWindow} from './calendar-model.mjs';

const el = id => document.getElementById(id);
const query = new URL(location.href).searchParams;
const today = () => localDay(Date.now());
const reports = (JSON.parse(el('published-event-reports').textContent) || []).map(reportEvent);
const closures = JSON.parse(el('calendar-closures').textContent).map(notice => reportEvent({
  ...notice, event_type:'Closure', description:notice.body, closure:true
}));
const views = ['calendar','list','archive'];
let view = views.includes(query.get('view')) ? query.get('view') : 'calendar';
let month = monthIsValid(query.get('month')) ? query.get('month') : today().slice(0,7);
let year = query.get('year') || '', series = query.get('series') || '', type = query.get('type') || '';
let before = query.get('before') || '';
if (!Number.isFinite(Date.parse(before))) before = '';
let day = query.get('day') || '';
if (!monthCells(month).includes(day)) day = '';
let reportsOnly = false;
let rows = [], seriesNames = new Map(), requestNumber = 0;
const labelDate = (day, options) => new Intl.DateTimeFormat('en-US', {...options,timeZone:'UTC'}).format(new Date(day+'T12:00:00Z'));
const prettyMonth = () => labelDate(month+'-01',{month:'long',year:'numeric'});
const prettyDay = day => labelDate(day,{month:'long',day:'numeric',year:'numeric'});

function updateLocation() {
  const url = new URL(location.href);
  const state = {view, month: view === 'archive' ? '' : month, day, year, series, type, before};
  for (const [key,value] of Object.entries(state)) {
    if (value) url.searchParams.set(key,value);
    else url.searchParams.delete(key);
  }
  history.replaceState(history.state, '', url);
}

function options(id, values, current, label) {
  const select = el(id);
  select.replaceChildren(new Option(label,''));
  for (const [value,name] of values) select.add(new Option(name,value));
  if (current && ![...select.options].some(option => option.value === current)) select.add(new Option(current,current));
  select.value = current;
}

function eventCard(event) {
  const article = node('article','','ocs__card ocs__stack');
  const link = node('a',event.title);
  link.href = eventLink(event.id);
  if (event.source) {
    const url = new URL(location.href);
    url.search = new URLSearchParams({view:'calendar', month:event.startDay.slice(0,7), day:event.startDay});
    url.hash = 'event-calendar';
    link.href = url;
  }
  const title = node('h4');
  title.append(link);
  const time = node('time',event.dates || (event.source ? prettyDay(event.startDay) : timestamp(event.starts_at_utc,event.timezone)));
  time.dateTime = event.source ? event.startDay : event.starts_at_utc;
  const meta = node('div','','ocs__links');
  meta.append(time,node('span',event.location));
  if (event.state === 'cancelled') meta.append(node('strong','Cancelled','ocs__status-pill ocs__status-pill--warn'));
  article.append(title,meta,node('p',event.description,'ocs__description'));
  if (event.closure) {
    link.href = event.source;
  } else if (event.source) {
    const source = node('a','Read the UESL event report');
    source.href = event.source; article.append(source);
  }
  return article;
}

function selectDay(key) {
  day = key;
  render();
  el('calendar-results-heading').focus();
}

// OCS student/calendar uses FullCalendar 5 with three day-grid views.
const narrow = matchMedia('(max-width: 680px)');
const filters = el('calendar-filters');
function sizeFilters() {
  filters.open = !narrow.matches;
  filters.querySelector('summary').hidden = !narrow.matches;
}
sizeFilters();
narrow.addEventListener('change', sizeFilters);
const viewButtons = 'dayGridMonth,dayGridWeek,dayGridDay';
const toolbar = () => narrow.matches
  ? {left:'prev,next', center:'title', right:'today'}
  : {left:'prev,next today', center:'title', right:viewButtons};
let range, source = 'all';
const dateKey = date => date.toISOString().slice(0,10);
const calendar = new FullCalendar.Calendar(el('uesl-calendar'), {
  timeZone: 'UTC',
  initialDate: day || (month === today().slice(0,7) ? today() : month + '-01'),
  initialView: 'dayGridMonth',
  headerToolbar: toolbar(),
  footerToolbar: narrow.matches ? {left:viewButtons} : false,
  height: 'auto',
  dayMaxEvents: true,
  views: {dayGridMonth: {titleFormat: {month:narrow.matches ? 'short' : 'long', year:'numeric'}}},
  buttonText: {today:'Today', month:'Month', week:'Week', day:'Day'},
  datesSet(info) {
    const first = dateKey(info.start);
    const last = dateKey(new Date(info.end.valueOf()-1));
    if (range?.first === first && range.last === last) return;
    range = {first,last};
    month = dateKey(calendar.getDate()).slice(0,7);
    if (day && (day < first || day > last)) day='';
    if (view === 'calendar') load();
  },
});
narrow.addEventListener('change', () => calendar.batchRendering(() => {
  calendar.setOption('headerToolbar', toolbar());
  calendar.setOption('footerToolbar', narrow.matches ? {left:viewButtons} : false);
}));

function displayEvents(events) {
  calendar.batchRendering(() => {
    calendar.removeAllEventSources();
    calendar.addEventSource(events.map(event => {
      const end = new Date(event.endDay + 'T00:00:00Z');
      end.setUTCDate(end.getUTCDate()+1);
      return {
        id: String(event.id), title: event.title + (event.state === 'cancelled' ? ' · Cancelled' : ''),
        // Place each gathering on the venue’s calendar date; its detail link supplies the time.
        start: event.startDay, end: dateKey(end), allDay: true,
        url: event.source || eventLink(event.id),
        classNames: [event.closure ? 'fc-event-break' : event.source ? 'priority-p2' : 'priority-p1']
      };
    }));
  });
}

function render() {
  const archive = view === 'archive';
  const cells = archive ? [] : monthCells(month).filter(Boolean);
  const search = el('calendar-search').value.trim().toLowerCase();
  const start = el('filter-start').value, end = el('filter-end').value;
  const period = view === 'calendar' && range ? range : {first:cells[0],last:cells.at(-1)};
  const visible = rows.filter(e => (source === 'all' || source === (e.closure ? 'closures' : e.source ? 'reports' : 'events')) &&
    (!search || [e.title,e.location,e.description].join(' ').toLowerCase().includes(search)) &&
    (!start || e.endDay >= start) && (!end || e.startDay <= end) &&
    (!type || e.event_type === type) && (archive ?
    (!year || e.startDay.startsWith(year+'-')) && (!series || String(e.series_id) === series) :
    inPeriod(e,period.first,period.last)));
  updateLocation();
  if (view === 'calendar') displayEvents(visible);
  const filtered = !archive && day ? visible.filter(e => inPeriod(e,day)) : visible;
  el('clear-calendar-day').hidden = !day || archive;
  el('clear-calendar-before').hidden = !archive || !before;
  el('calendar-results-heading').textContent = archive ? (before ? 'Previous editions' : 'Past gatherings') :
    day ? prettyDay(day) : view === 'calendar' ? calendar.view.title : prettyMonth();
  const status = el('calendar-status');
  status.textContent = filtered.length ? filtered.length + (filtered.length === 1 ? ' entry' : ' entries') :
    archive ? 'No past gatherings match these filters.' : day ? 'No gatherings on this date.' : 'No calendar entries match this view.';
  if (reportsOnly) status.append(' The live calendar is unavailable. Showing published UESL dates only.');
  const results = el('calendar-results');
  results.replaceChildren();
  if (archive) {
    for (const group of archiveGroups(filtered,seriesNames)) {
      const section = node('section','','ocs__stack');
      section.append(node('h4',group.year+' · '+group.series));
      const cards = node('div','','ocs__grid cols-2');
      cards.append(...group.events.map(eventCard)); section.append(cards); results.append(section);
    }
  } else {
    const cards = node('div','','ocs__grid cols-2');
    cards.append(...filtered.map(eventCard)); results.append(cards);
  }
}

async function load() {
  const version = ++requestNumber;
  const archive = view === 'archive';
  const closureChip = document.querySelector('[data-source="closures"]');
  closureChip.hidden = archive;
  if (archive && source === 'closures') document.querySelector('[data-source="all"]').click();
  updateLocation();
  el('month-field').hidden = archive;
  el('uesl-calendar').hidden = view !== 'calendar';
  el('year-field').hidden = el('series-field').hidden = !archive;
  el('calendar-month').value = month;
  for (const item of document.querySelectorAll('[data-calendar-view]')) {
    const active = item.dataset.calendarView === view;
    item.classList.toggle('active',active); item.setAttribute('aria-pressed',String(active));
  }
  el('calendar-status').textContent = 'Loading gatherings…';
  el('calendar-retry').hidden = true;
  el('calendar-results').replaceChildren();
  el('calendar-type').disabled = el('archive-year').disabled = el('archive-series').disabled = true;
  el('clear-calendar-day').hidden = el('clear-calendar-before').hidden = true;
  const cutoff = new Date(Math.min(Date.now(), before ? Date.parse(before) : Infinity));
  const days = monthCells(month).filter(Boolean);
  const first = view === 'calendar' && range ? range.first : days[0];
  const last = view === 'calendar' && range ? range.last : days.at(-1);
  const publications = archive ? reports : [...reports, ...closures];
  const sourced = publications.filter(e => archive ? e.endDay < localDay(cutoff) : inPeriod(e,first,last));
  reportsOnly = false;
  try {
    const window = view === 'calendar' && range ? {
      from: new Date(Date.parse(first)-86400000).toISOString(),
      until: new Date(Date.parse(last)+172800000).toISOString()
    } : monthWindow(month);
    const params = new URLSearchParams(archive ? {until:cutoff.toISOString()} : window);
    const items = [];
    for (let page = 1; ; page++) {
      params.set('page',page);
      const batch = await communityRequest('/events?'+params);
      if (version !== requestNumber) return;
      items.push(...batch);
      if (batch.length < 50) break;
    }
    rows = items.filter(e => !archive || Date.parse(e.ends_at_utc) <= cutoff.getTime()).map(calendarEvent);
    rows.push(...sourced);
    rows.sort((a,b) => a.starts_at_utc.localeCompare(b.starts_at_utc));
    if (archive && rows.some(e => e.series_id)) {
      const names = await communityRequest('/series');
      if (version !== requestNumber) return;
      seriesNames = new Map(names.map(s => [String(s.id),s.title]));
    }
  } catch {
    if (version !== requestNumber) return;
    rows = sourced;
    reportsOnly = true;
    el('calendar-retry').hidden = false;
  }
  const allTypes = [...new Set(rows.map(e=>e.event_type))].sort();
  options('calendar-type',allTypes.map(t=>[t,t]),type,'All types');
  if (archive) {
    const years = [...new Set(rows.map(e=>e.startDay.slice(0,4)))].sort().reverse();
    options('archive-year',years.map(y=>[y,y]),year,'All years');
    const ids = new Set(rows.map(e=>String(e.series_id)));
    options('archive-series',[...seriesNames].filter(([id])=>ids.has(id) || id === series),series,'All series');
  }
  el('calendar-type').disabled = el('archive-year').disabled = el('archive-series').disabled = false;
  render();
}

function changeMonth(value) {
  if (!monthIsValid(value)) return;
  month=value; day=''; calendar.gotoDate(value+'-01'); load();
}
el('calendar-month').onchange = e => changeMonth(e.target.value);
for (const field of ['calendar-search','filter-start','filter-end']) el(field).oninput = render;
for (const chip of document.querySelectorAll('[data-source]')) chip.onclick = () => {
  source = chip.dataset.source;
  for (const button of chip.parentElement.querySelectorAll('button')) {
    button.classList.toggle('active',button === chip);
    button.setAttribute('aria-pressed',String(button === chip));
  }
  render();
};
el('calendar-type').onchange = e => { type=e.target.value; render(); };
el('archive-year').onchange = e => { year=e.target.value; render(); };
el('archive-series').onchange = e => { series=e.target.value; render(); };
el('clear-calendar-day').onclick = () => selectDay('');
el('clear-calendar-before').onclick = () => { before=''; load(); };
el('calendar-retry').onclick = load;
for (const item of document.querySelectorAll('[data-calendar-view]')) item.onclick = () => {
  if (view === item.dataset.calendarView) return;
  view=item.dataset.calendarView; day=''; year=''; series=''; before=''; load();
  if (view === 'calendar') calendar.updateSize();
};
document.addEventListener('uesl-community-updated',load);
calendar.render();
if (view !== 'calendar') load();
