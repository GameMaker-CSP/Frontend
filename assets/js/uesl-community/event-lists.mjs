import {nextGatherings} from './calendar-model.mjs';
import { button, eventLink, node, request, timestamp } from './event-api.mjs';
import { refreshCommunity } from './community.mjs';
import { refreshEvents } from './events.mjs';
import { photoPreview } from './photo-gallery.mjs';

for (const section of document.querySelectorAll('[data-event-feed]')) {
  const feed = section.dataset.eventFeed;
  const list = section.querySelector('[data-event-items]');
  const status = section.querySelector('[data-event-status]');
  const agenda = feed === 'fortnight';
  const upcoming = agenda || feed === 'upcoming';
  const limit = upcoming ? 2 : 20;
  let offset = 0;
  let generation = 0;
  const fallback = section.querySelector('[data-community-feed]');
  const dates = section.querySelector('[data-events-list]');
  const more = button('Load more', () => load());
  more.hidden = true;
  section.append(more);
  const path = feed === 'albums' ? 'albums=true&' : upcoming ? 'upcoming=true&' : '';

  function renderAgenda(live = []) {
    const entries = nextGatherings(live, limit);
    list.replaceChildren();
    for (const event of entries) {
      const row = node('article');
      const link = node('a', event.title);
      link.href = event.source || eventLink(event.id);
      const when = node('time', timestamp(event.starts_at_utc, event.timezone));
      when.dateTime = event.starts_at_utc;
      const meta = node('p', '', 'ocs__caption');
      meta.append(when, ' · ', event.location);
      row.append(link, meta);
      list.append(row);
    }
    status.textContent = entries.length ? '' : 'No gatherings are scheduled in the next 14 days.';
  }

  async function load(reset = false) {
    const run = ++generation;
    if (reset) { list.replaceChildren(); offset = 0; }
    if (agenda) renderAgenda();
    else status.textContent = 'Loading…';
    more.disabled = true;
    try {
      const events = await request(`?${path}limit=${limit}&offset=${offset}`);
      if (run !== generation) return;
      fallback?.replaceChildren();
      if (agenda) {
        renderAgenda(events);
        more.hidden = true;
        return;
      }
      for (const event of events) {
        const card = node('article', '', 'ocs__card ocs__stack');
        const title = node('h3', event.title);
        const date = node('time', timestamp(event.starts_at_utc, event.timezone));
        date.dateTime = event.starts_at_utc;
        const link = node('a', feed === 'albums' ? 'View event photos' : 'Event details', 'ocs__btn accent');
        link.href = eventLink(event.id) + (feed === 'albums' ? '#event-photos' : '');
        link.setAttribute('aria-label', `${link.textContent}: ${event.title}`);
        const actions = node('div', '', 'ocs__links');
        actions.append(link);
        card.append(title, date, node('p', event.location));
        if (event.description && feed !== 'albums') card.append(node('p', event.description, 'ocs__description'));
        if (feed === 'albums' && event.cover) card.append(photoPreview(event.cover));
        card.append(actions);
        if (event.state === 'cancelled') title.append(' · Cancelled');
        list.append(card);
      }
      offset += events.length;
      more.textContent = 'Load more';
      more.hidden = upcoming || events.length < limit;
      const item = feed === 'albums' ? 'album' : 'event';
      status.textContent = offset ? `${offset} ${item}${offset === 1 ? '' : 's'} shown.` :
        feed === 'albums' ? 'No event albums have been published yet.' : dates ? '' : 'No confirmed events are listed yet.';
      if (dates) {
        dates.dataset.liveCount = String(offset);
        refreshEvents(dates);
      }
    } catch {
      if (run !== generation) return;
      if (!offset) {
        if (dates) dates.dataset.liveCount = '0';
        await refreshCommunity(section);
        if (run !== generation) return;
      }
      status.textContent = 'Could not load live events. Try again.';
      more.textContent = 'Retry';
      more.hidden = false;
    } finally {
      if (run === generation) more.disabled = false;
    }
  }
  document.addEventListener('uesl-community-updated', () => load(true));
  load();
}
