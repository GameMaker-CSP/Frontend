import {communityRequest} from './community.mjs';
import {eventLink} from './event-api.mjs';
import {calendarEvent, localDay, monthIsValid, reportEvent} from './calendar-model.mjs';

const data = id => JSON.parse(document.getElementById(id).textContent);
const reports = data('published-event-reports');
const query = new URL(location.href).searchParams;
const dayMs = 86400000;
const dateKey = date => date.toISOString().slice(0,10);
const errorBox = document.getElementById('calendar-error');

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
    const editions = series ? [] : reports.map(e => e.starts_on);
    try {
      const previous = await fetchEvents(params);
      editions.push(...previous.filter(e => Date.parse(e.ends_at_utc) <= cutoff).map(e => calendarEvent(e).startDay));
    } catch { /* The calendar still opens with its published dates. */ }
    return editions.sort().at(-1) || localDay(cutoff);
  }
  return localDay(Date.now());
}

const narrow = matchMedia('(max-width: 680px)');
const views = 'dayGridMonth,dayGridWeek,dayGridDay';
const toolbar = () => ({left:'prev,next today',center:'title',right:narrow.matches ? '' : views});
let latestRequest = 0;
const calendar = new FullCalendar.Calendar(document.getElementById('uesl-calendar'), {
  initialDate:await initialDate(), initialView:'dayGridMonth', timeZone:'UTC',
  headerToolbar:toolbar(), footerToolbar:narrow.matches ? {left:views} : false,
  height:'auto', dayMaxEvents:true,
  buttonText:{today:'Today',month:'Month',week:'Week',day:'Day'},
  views:{dayGridMonth:{titleFormat:{month:narrow.matches ? 'short' : 'long',year:'numeric'}}},
  eventSources:[
    reports.map(e => entry(reportEvent(e),e.source,'priority-p2')),
    data('calendar-closures').map(e => entry(reportEvent(e),e.source,'fc-event-break')),
    async range => {
      const current = ++latestRequest;
      try {
        const events = await fetchEvents({
          from:new Date(range.start.valueOf()-dayMs).toISOString(),
          until:new Date(range.end.valueOf()+dayMs).toISOString()
        });
        if (current === latestRequest) errorBox.hidden = true;
        return events.map(e => entry(calendarEvent(e),eventLink(e.id),'priority-p1'));
      } catch (error) {
        if (current === latestRequest) errorBox.hidden = false;
        throw error;
      }
    }
  ],
  datesSet() {
    const url = new URL(location.href);
    url.search = new URLSearchParams({view:'calendar',month:dateKey(calendar.getDate()).slice(0,7)});
    history.replaceState(history.state,'',url);
  }
});
narrow.addEventListener('change',() => calendar.batchRendering(() => {
  calendar.setOption('headerToolbar',toolbar());
  calendar.setOption('footerToolbar',narrow.matches ? {left:views} : false);
}));
document.getElementById('calendar-retry').onclick = () => calendar.refetchEvents();
document.addEventListener('uesl-community-updated',() => calendar.refetchEvents());
calendar.render();
