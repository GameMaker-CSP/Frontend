import {communityRequest} from './community.mjs';
import {node, eventLink, timestamp} from './event-api.mjs';
import {archiveGroups, calendarEvent, reportEvent, inPeriod, localDay, monthCells, monthIsValid, monthWindow, shiftMonth} from './calendar-model.mjs';

const el = id => document.getElementById(id);
const query = new URL(location.href).searchParams;
const today = () => localDay(Date.now());
const reports = (JSON.parse(el('published-event-reports').textContent) || []).map(reportEvent);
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
  const time = node('time',event.source ? prettyDay(event.startDay) : timestamp(event.starts_at_utc,event.timezone));
  time.dateTime = event.source ? event.startDay : event.starts_at_utc;
  const meta = node('div','','ocs__links');
  meta.append(time,node('span',event.location));
  if (event.state === 'cancelled') meta.append(node('strong','Cancelled','ocs__status-pill ocs__status-pill--warn'));
  article.append(title,meta,node('p',event.description,'ocs__description'));
  if (event.source) {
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

function monthTable(events) {
  const table = node('table','','ocs__table');
  table.createCaption().textContent = prettyMonth();
  const header = table.createTHead().insertRow();
  for (const weekday of ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday']) {
    const th = node('th');
    th.scope = 'col';
    const abbr = node('abbr',weekday.slice(0,2));
    abbr.title = weekday;
    th.append(abbr); header.append(th);
  }
  const body = table.createTBody();
  let week;
  monthCells(month).forEach((key,index) => {
    if (index % 7 === 0) week = body.insertRow();
    const cell = week.insertCell();
    if (!key) return;
    const date = Number(key.slice(-2));
    const count = events.filter(event => inPeriod(event,key)).length;
    if (count) {
      const link = node('a',String(date));
      const url = new URL(location.href);
      url.searchParams.set('day',key);
      url.hash = 'calendar-results-heading';
      link.href = url;
      link.setAttribute('aria-label',prettyDay(key) + ', ' + count + (count === 1 ? ' event' : ' events'));
      if (day === key) link.setAttribute('aria-current','true');
      link.addEventListener('click',event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault(); selectDay(key);
      });
      cell.append(link);
    } else cell.textContent = date;
    if (key === today()) cell.setAttribute('aria-current','date');
  });
  return table;
}

function render() {
  const archive = view === 'archive';
  const cells = archive ? [] : monthCells(month).filter(Boolean);
  const visible = rows.filter(e => (!type || e.event_type === type) && (archive ?
    (!year || e.startDay.startsWith(year+'-')) && (!series || String(e.series_id) === series) :
    inPeriod(e,cells[0],cells.at(-1))));
  updateLocation();
  el('calendar-grid').replaceChildren(...(view === 'calendar' ? [monthTable(visible)] : []));
  const filtered = !archive && day ? visible.filter(e => inPeriod(e,day)) : visible;
  el('clear-calendar-day').hidden = !day || archive;
  el('clear-calendar-before').hidden = !archive || !before;
  el('calendar-results-heading').textContent = archive ? (before ? 'Previous editions' : 'Past gatherings') :
    day ? prettyDay(day) : prettyMonth();
  const status = el('calendar-status');
  status.textContent = filtered.length ? filtered.length + (filtered.length === 1 ? ' gathering' : ' gatherings') :
    archive ? 'No past gatherings match these filters.' : day ? 'No gatherings on this date.' : 'No gatherings scheduled for this month with these filters.';
  if (reportsOnly) status.append(' The live calendar is unavailable. Only published UESL reports are shown.');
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
  updateLocation();
  el('month-field').hidden = el('month-controls').hidden = archive;
  el('year-field').hidden = el('series-field').hidden = !archive;
  el('calendar-month').value = month;
  el('previous-month').disabled = month === '1900-01';
  el('next-month').disabled = month === '9998-12';
  for (const item of document.querySelectorAll('[data-calendar-view]')) {
    const active = item.dataset.calendarView === view;
    item.classList.toggle('fill',active); item.setAttribute('aria-pressed',String(active));
  }
  el('calendar-status').textContent = 'Loading gatherings…';
  el('calendar-retry').hidden = true;
  el('calendar-results').replaceChildren(); el('calendar-grid').replaceChildren();
  el('calendar-type').disabled = el('archive-year').disabled = el('archive-series').disabled = true;
  el('clear-calendar-day').hidden = el('clear-calendar-before').hidden = true;
  const cutoff = new Date(Math.min(Date.now(), before ? Date.parse(before) : Infinity));
  const days = monthCells(month).filter(Boolean);
  const sourced = reports.filter(e => archive ? e.endDay < localDay(cutoff) : inPeriod(e, days[0], days.at(-1)));
  reportsOnly = false;
  try {
    const params = new URLSearchParams(archive ? {until:cutoff.toISOString()} : monthWindow(month));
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
  month=value; day=''; load();
}
el('calendar-month').onchange = e => changeMonth(e.target.value);
el('previous-month').onclick = () => changeMonth(shiftMonth(month,-1));
el('next-month').onclick = () => changeMonth(shiftMonth(month,1));
el('current-month').onclick = () => changeMonth(today().slice(0,7));
el('calendar-type').onchange = e => { type=e.target.value; render(); };
el('archive-year').onchange = e => { year=e.target.value; render(); };
el('archive-series').onchange = e => { series=e.target.value; render(); };
el('clear-calendar-day').onclick = () => selectDay('');
el('clear-calendar-before').onclick = () => { before=''; load(); };
el('calendar-retry').onclick = load;
for (const item of document.querySelectorAll('[data-calendar-view]')) item.onclick = () => {
  if (view === item.dataset.calendarView) return;
  view=item.dataset.calendarView; day=''; year=''; series=''; before=''; load();
};
document.addEventListener('uesl-community-updated',load);
load();
