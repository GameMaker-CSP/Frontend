import {communityRequest} from './community.mjs';
import {eventLink, node, timestamp, photoURL} from './event-api.mjs';
import {buildEventList, calendarEvent, eventCalendarFile, localDay, monthIsValid, reportEvent} from './calendar-model.mjs';
import {readAloudButton} from './read-aloud.mjs';
import {baseurl} from '../api/config.js';

const data = id => JSON.parse(document.getElementById(id).textContent);
const reports = data('published-event-reports');
const gallery = data('calendar-gallery');
const closures = data('calendar-closures').map(e => ({...reportEvent(e), event_type:'Closure', closure:true}));
const reportRows = reports.map(reportEvent);
const query = new URL(location.href).searchParams;
const dayMs = 86400000;
const dateKey = date => date.toISOString().slice(0,10);
const errorBox = document.getElementById('calendar-error');

// The calendar receives published reports, closures, and live event records.
// OCS uses day-grid views. Keep each gathering on its venue's local dates.
function entry(event, url, className) {
  return {
    id:String(event.id), title:event.title + (event.state === 'cancelled' ? ' · Cancelled' : ''),
    start:event.startDay, end:dateKey(new Date(Date.parse(event.endDay) + dayMs)),
    allDay:true, url, classNames:[className]
  };
}

async function fetchEvents(filters) {
  const events = [];
  const params = new URLSearchParams(filters);
  for (let page = 1; ; page++) {
    params.set('page',page);
    const batch = await communityRequest('/events?' + params);
    events.push(...batch);
    if (batch.length < 50) return events;
  }
}

async function initialDate() {
  const month = query.get('month'), day = query.get('day');
  if (monthIsValid(month)) {
    if (day?.startsWith(month + '-') && /^\d{4}-\d{2}-\d{2}$/.test(day) &&
        Number.isFinite(Date.parse(day)) && dateKey(new Date(day)) === day) return day;
    return month === localDay(Date.now()).slice(0,7) ? localDay(Date.now()) : month + '-01';
  }
  if (query.get('view') === 'archive') {
    const cutoff = new Date(Math.min(Date.now(),Date.parse(query.get('before')) || Date.now()));
    const series = query.get('series');
    const params = {until:cutoff.toISOString()};
    if (series) params.series_id = series;
    const editions = series ? [] : reports.map(e => e.starts_on).filter(day => day <= localDay(cutoff));
    try {
      const previous = await fetchEvents(params);
      editions.push(...previous.filter(e => Date.parse(e.ends_at_utc) <= cutoff).map(e => calendarEvent(e).startDay));
    } catch { /* The calendar still opens with its published dates. */ }
    return editions.sort().at(-1) || localDay(cutoff);
  }
  return localDay(Date.now());
}

const narrow = matchMedia('(max-width: 1000px)');
const views = 'dayGridMonth,dayGridWeek,dayGridDay';
const toolbar = () => ({left:'prev,next today',center:'title',right:narrow.matches ? '' : views});
const type = document.getElementById('calendar-type');
const search = document.getElementById('calendar-search');
const past = document.getElementById('calendar-past');
const closed = document.getElementById('calendar-include-closures');
const upcomingCards = document.getElementById('upcoming-events');
const pastCards = document.getElementById('past-events');
const upcomingEmpty = document.getElementById('upcoming-events-empty');
const pastEmpty = document.getElementById('past-events-empty');
const count = document.getElementById('event-count');
const more = document.getElementById('events-more');
let rows = buildEventList(reportRows, Date.now(), 'full');
let visibleLimit = 6;
let generation = 0;
const savedView = () => { try { return localStorage.getItem('uesl-events-view'); } catch { return null; } };
let activeView = ['calendar','easy'].includes(query.get('view')) ? query.get('view') : savedView() === 'easy' ? 'easy' : 'events';

function matches(event) {
  const term = search.value.trim().toLowerCase();
  return (!type.value || (event.event_type || 'Gathering') === type.value) &&
    (past.checked || event.endDay >= localDay(Date.now())) &&
    (!term || [event.title,event.description,event.location].join(' ').toLowerCase().includes(term));
}
function url(event) { return event.source || eventLink(event.id); }
const buttonTones = ['accent','alert-red','alert-yellow','alert-green'];
function card(event, index) {
  const isPast = event.endDay < localDay(Date.now());
  const item = node('article','','ocs__card ' + (isPast ? 'ocs__status-pill--bad' : 'ocs__callout'));
  item.id = 'gathering-' + event.id;
  const photo = gallery.find(p => p.id === event.gallery_id) || gallery.find(p => p.source === event.source);
  if (photo) {
    const image = node('img','','ocs__image-frame ocs__module-image');
    image.src = photo.image + '?format=500w';
    image.alt = photo.alt;
    image.loading = 'lazy';
    item.append(image);
  } else if (event.cover_photo_id) {
    const image = node('img','','ocs__image-frame ocs__module-image');
    image.src = photoURL('/api/events/' + event.id + '/photos/' + event.cover_photo_id + '/thumb');
    image.alt = event.title + ' featured photo';
    image.loading = 'lazy';
    item.append(image);
  }
  const meta = node('div','','ocs__links');
  meta.append(node('span',event.event_type || 'Event','ocs__badge'));
  if (event.state === 'cancelled') meta.append(node('span','Cancelled','ocs__badge'));
  else if (isPast) meta.append(node('span','Past event','ocs__status-pill ocs__status-pill--bad'));
  const heading = node('h3',event.title);
  const date = node('time',event.source && !event.timezone ? new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:'UTC'}).format(new Date(event.startDay)) : timestamp(event.starts_at_utc,event.timezone));
  date.dateTime = event.starts_at_utc;
  const link = node('a',event.source ? 'Event information →' : 'Event details →',`ocs__btn ${buttonTones[index % buttonTones.length]}`);
  link.href = url(event);
  const details = node('p','','ocs__caption');
  details.append(date,' · ',event.location);
  item.append(meta,heading,details,node('p',event.description,'ocs__description'),link);
  return item;
}
// ---- Easy view: at most 3 upcoming events, plain words, big buttons, read aloud ----
const easyList = document.getElementById('easy-events');
const easyEmpty = document.getElementById('easy-events-empty');
const easyIntro = document.getElementById('easy-intro');
// ocs__stack sets display: grid, so the hidden attribute alone would not hide these.
const showIf = (element, shown) => { element.hidden = !shown; element.classList.toggle('ocs__hidden', !shown); };
function photoFor(event) {
  const photo = gallery.find(p => p.id === event.gallery_id) || gallery.find(p => p.source === event.source);
  if (photo) return {src: photo.image + '?format=750w', alt: photo.alt};
  if (event.cover_photo_id) return {src: photoURL('/api/events/' + event.id + '/photos/' + event.cover_photo_id + '/thumb'), alt: event.title + ' photo'};
  return null;
}
function spokenEvent(event) {
  return [event.title + '.', event.when.replace(' · in ', '. In ').replace(' · ', '. ') + '.', 'At ' + event.location + '.', event.description || ''].join(' ');
}
function saveCalendarFile(event) {
  const file = new Blob([eventCalendarFile(event)], {type: 'text/calendar'});
  const link = node('a');
  link.href = URL.createObjectURL(file);
  link.download = event.title.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase() + '.ics';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function easyCard(event) {
  const item = node('article','','ocs__card ocs__stack');
  const headingId = 'easy-' + event.id;
  item.setAttribute('aria-labelledby', headingId);
  const photo = photoFor(event);
  if (photo) {
    const image = node('img','','ocs__image-frame');
    Object.assign(image, {src: photo.src, alt: photo.alt, loading: 'lazy'});
    item.append(image);
  }
  const heading = node('h3', event.title);
  heading.id = headingId;
  const when = node('p');
  when.append(node('strong', '📅 ' + event.when));
  const where = node('p');
  where.append(node('strong', '📍 ' + event.location));
  item.append(heading, when, where);
  if (event.description) item.append(node('p', event.description, 'ocs__description'));
  const main = node('div','','ocs__links');
  const more = node('a', event.source ? 'Read more on UESL’s site' : 'See this event', 'ocs__btn accent');
  more.href = url(event);
  main.append(readAloudButton(() => spokenEvent(event), '🔊 Read to me', 'ocs__btn fill'), more);
  const ready = node('section','','ocs__stack');
  const readyHeading = node('h4', 'Get ready');
  const tools = node('div','','ocs__links');
  const directions = node('a', '🗺️ Directions', 'ocs__btn');
  directions.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(event.location);
  directions.setAttribute('aria-label', 'Directions to ' + event.location);
  const calendarButton = node('button', '📅 Add to my calendar', 'ocs__btn');
  calendarButton.type = 'button';
  calendarButton.setAttribute('aria-label', 'Add ' + event.title + ' to my calendar');
  calendarButton.addEventListener('click', () => saveCalendarFile(event));
  const ask = node('a', '❓ Ask about this event', 'ocs__btn');
  ask.href = `${baseurl}/contact/?topic=event&event=${encodeURIComponent(event.title)}`;
  tools.append(directions, calendarButton, ask);
  ready.append(readyHeading, tools);
  item.append(main, ready);
  return item;
}
function renderEasy() {
  const events = buildEventList(rows, Date.now(), 'easy');
  easyList.replaceChildren(...events.map(easyCard));
  showIf(easyEmpty, events.length === 0);
  showIf(easyIntro, events.length > 0);
}

function renderCards() {
  const today = localDay(Date.now());
  const visible = rows.filter(matches);
  const upcoming = visible.filter(event => event.endDay >= today)
    .sort((a,b) => a.startDay.localeCompare(b.startDay));
  const pastEvents = visible.filter(event => event.endDay < today)
    .sort((a,b) => b.startDay.localeCompare(a.startDay));
  upcomingCards.replaceChildren(...upcoming.slice(0,visibleLimit).map((event, index) => card(event, index)));
  pastCards.replaceChildren(...pastEvents.slice(0,visibleLimit).map((event, index) => card(event, index)));
  upcomingEmpty.hidden = upcoming.length > 0;
  pastEmpty.hidden = pastEvents.length > 0;
  count.textContent = visible.length ? visible.length + ' events' : 'No matching gatherings.';
  more.parentElement.hidden = upcoming.length <= visibleLimit && pastEvents.length <= visibleLimit;
}
function refresh() {
  calendar.refetchEvents();
  renderCards();
  renderEasy();
}
async function load() {
  const current = ++generation;
  try {
    const data = await fetchEvents({});
    if (current !== generation) return;
    rows = buildEventList([...reportRows,...data.map(calendarEvent)], Date.now(), 'full');
    errorBox.hidden = true;
  } catch {
    if (current !== generation) return;
    errorBox.hidden = false;
  }
  const selected = type.value;
  const types = [...new Set(rows.map(e => e.event_type || 'Gathering'))].sort();
  type.replaceChildren(new Option('All events',''),...types.map(v=>new Option(v,v)));
  type.value = types.includes(selected) ? selected : '';
  refresh();
}
const calendar = new FullCalendar.Calendar(document.getElementById('uesl-calendar'), {
  initialDate:await initialDate(), initialView:'dayGridMonth', timeZone:'UTC',
  headerToolbar:toolbar(), footerToolbar:narrow.matches ? {left:views} : false,
  height:'auto', dayMaxEvents:true,
  buttonText:{today:'Today',month:'Month',week:'Week',day:'Day'},
  views:{dayGridMonth:{titleFormat:{month:narrow.matches ? 'short' : 'long',year:'numeric'}}},
  events: (_range, success) => success([
    ...rows.filter(matches).map(e => entry(e,url(e),e.source ? 'priority-p2' : 'priority-p1')),
    ...closures.filter(e => closed.checked && matches(e)).map(e => entry(e,e.source,'fc-event-break'))
  ]),
  datesSet() {
    if (activeView !== 'calendar') return;
    const url = new URL(location.href);
    url.searchParams.set('view', 'calendar');
    url.searchParams.set('month', dateKey(calendar.getDate()).slice(0,7));
    for (const key of ['day','series','before']) url.searchParams.delete(key);
    history.replaceState(history.state,'',url);
  }
});
const calendarView = document.getElementById('calendar-view');
const eventsView = document.getElementById('events-view');
const easyView = document.getElementById('easy-view');
const viewButtons = [...document.querySelectorAll('[data-event-view]')];
function setView(view) {
  activeView = view;
  const showCalendar = view === 'calendar';
  for (const [section, shown] of [[calendarView, showCalendar], [eventsView, view === 'events'], [easyView, view === 'easy']]) {
    section.hidden = !shown;
    section.classList.toggle('ocs__hidden', !shown);
  }
  for (const button of viewButtons) {
    const active = button.dataset.eventView === view;
    button.classList.toggle('fill', active);
    button.setAttribute('aria-pressed', String(active));
  }
  const url = new URL(location.href);
  for (const key of ['view','month','day','series','before']) if (!showCalendar || key === 'view') url.searchParams.delete(key);
  if (view !== 'events') url.searchParams.set('view', view);
  history.replaceState(history.state,'',url);
  if (showCalendar) requestAnimationFrame(() => calendar.updateSize());
}
for (const button of viewButtons) button.addEventListener('click', () => {
  try { localStorage.setItem('uesl-events-view', button.dataset.eventView); } catch { /* Private browsing can block saving. */ }
  setView(button.dataset.eventView);
});
setView(activeView);
narrow.addEventListener('change',() => calendar.batchRendering(() => {
  calendar.setOption('headerToolbar',toolbar());
  calendar.setOption('footerToolbar',narrow.matches ? {left:views} : false);
}));
for (const field of [type,search,past,closed]) field.addEventListener('input',() => {
  visibleLimit = 6;
  refresh();
});
more.addEventListener('click',() => { visibleLimit += 6; renderCards(); });
document.getElementById('calendar-retry').onclick = load;
document.addEventListener('uesl-community-updated',load);
calendar.render();
renderCards();
renderEasy();
if (location.hash.startsWith('#gathering-')) document.getElementById(location.hash.slice(1))?.scrollIntoView();
load();
