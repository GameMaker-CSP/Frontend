import {nextGatherings} from './calendar-model.mjs';
import {eventLink, request, timestamp} from './event-api.mjs';

const banner = document.getElementById('next-gathering');
let live = [];
let generation = 0;
let expiry;
function render() {
  clearTimeout(expiry);
  const [event] = nextGatherings(live, 1, Infinity);
  banner.hidden = !event;
  if (!event) return;
  const link = banner.querySelector('[data-next-title]');
  link.textContent = event.title;
  link.href = event.source ? banner.dataset.eventsUrl + '?view=events#gathering-' + encodeURIComponent(event.id) : eventLink(event.id);
  banner.querySelector('[data-next-details]').textContent = timestamp(event.starts_at_utc, event.timezone) + ' · ' + event.location;
  expiry = setTimeout(refresh, Math.min(2147483647, Math.max(1, Date.parse(event.ends_at_utc) - Date.now())));
}
async function refresh() {
  const run = ++generation;
  render();
  try {
    const result = await request('?upcoming=true&limit=2');
    if (run !== generation) return;
    live = result;
    render();
  } catch { /* Published organizer dates remain available during an API outage. */ }
}
document.addEventListener('uesl-community-updated', refresh);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
refresh();
