import {nextGatherings} from './calendar-model.mjs';
import {eventLink, photoURL} from './event-api.mjs';
import {communityRequest} from './community.mjs';

const banner = document.getElementById('next-gathering');
const card = document.getElementById('next-event-card');
const galleryNode = document.getElementById('calendar-gallery');
const gallery = galleryNode ? JSON.parse(galleryNode.textContent) : [];
const eventsUrl = card?.dataset.eventsUrl || banner?.dataset.eventsUrl;
let live = [];
let generation = 0;
let expiry;
const pageBackground = document.getElementById('home-bg');

function setPageBackground(url) {
  if (!pageBackground) return;
  pageBackground.style.backgroundImage = url ? `url(${JSON.stringify(url)})` : '';
}

function resolveBackground(event) {
  const fallback = gallery[0];
  if (!event) return fallback ? fallback.image + '?format=1500w' : null;
  const photo = event.gallery_id ? gallery.find(entry => entry.id === event.gallery_id)
    : event.source ? gallery.find(entry => entry.source === event.source) : null;
  if (photo) return photo.image + '?format=1500w';
  if (event.cover_photo_id) return photoURL('/api/events/' + event.id + '/photos/' + event.cover_photo_id + '/thumb');
  return fallback ? fallback.image + '?format=1500w' : null;
}

// Plain date from buildEventList ("Saturday, December 19 at 9:00 AM · in 4 days"), then the place on its own line.
function showWhenAndWhere(element, event) {
  element.replaceChildren('📅 ' + event.when, document.createElement('br'), '📍 ' + event.location);
}

function eventURL(event) {
  return event.source && eventsUrl
    ? eventsUrl + '?view=events#gathering-' + encodeURIComponent(event.id)
    : eventLink(event.id);
}

function renderCard(event) {
  if (!card) return;
  const content = card.querySelector('[data-next-card-content]');
  const empty = card.querySelector('[data-next-card-empty]');
  // ocs__stack sets display: grid, so the hidden attribute alone would not hide these.
  for (const [element, shown] of [[content, Boolean(event)], [empty, !event]]) {
    element.hidden = !shown;
    element.classList.toggle('ocs__hidden', !shown);
  }
  if (!event) return;
  card.querySelector('[data-next-card-title]').textContent = event.title;
  card.querySelector('[data-next-card-description]').textContent = event.description || '';
  showWhenAndWhere(card.querySelector('[data-next-card-details]'), event);
  card.querySelector('[data-next-card-link]').href = eventURL(event);
  const image = card.querySelector('[data-next-card-image]');
  const photo = event.gallery_id ? gallery.find(entry => entry.id === event.gallery_id)
    : event.source ? gallery.find(entry => entry.source === event.source) : null;
  const cover = event.cover_photo_id ? photoURL('/api/events/' + event.id + '/photos/' + event.cover_photo_id + '/thumb') : null;
  const fallback = gallery[0];
  const source = photo ? photo.image + '?format=500w' : cover || (fallback ? fallback.image + '?format=500w' : null);
  if (source) {
    image.src = source;
    image.alt = photo ? photo.alt : fallback ? fallback.alt : event.title;
    image.hidden = false;
  } else {
    image.removeAttribute('src');
    image.hidden = true;
  }
}

function render() {
  clearTimeout(expiry);
  const [event] = nextGatherings(live, 1, Infinity);
  if (banner) {
    banner.hidden = !event;
    if (event) {
      const link = banner.querySelector('[data-next-title]');
      link.textContent = event.title;
      link.href = eventURL(event);
      showWhenAndWhere(banner.querySelector('[data-next-details]'), event);
    }
  }
  renderCard(event);
  setPageBackground(resolveBackground(event));
  if (event) expiry = setTimeout(refresh, Math.min(2147483647, Math.max(1, Date.parse(event.ends_at_utc) - Date.now())));
}
async function refresh() {
  const run = ++generation;
  render();
  try {
    // Include cancelled events so a cancellation also hides the published file copy.
    const result = await communityRequest('/events?from=' + encodeURIComponent(new Date().toISOString()));
    if (run !== generation) return;
    live = result;
    render();
  } catch { /* Published organizer dates remain available during an API outage. */ }
}
document.addEventListener('uesl-community-updated', refresh);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
refresh();
