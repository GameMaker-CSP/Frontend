import { communityRequest } from './community.mjs';
import { eventLink, node, timestamp } from './event-api.mjs';

const $ = id => document.getElementById(id);
const selected = new Set();

function show(element, visible) {
  element.hidden = !visible;
  element.classList.toggle('ocs__hidden', !visible);
}

function showSignedOut() {
  show($('recommendations-content'), false);
  show($('recommendations-error'), true);
  $('recommendations-status').textContent = '';
}

function renderInterests(types, interests) {
  const container = $('interest-options');
  container.replaceChildren();
  selected.clear();
  for (const interest of interests) selected.add(interest);
  if (!types.length) {
    container.append(node('p', 'No event types are available yet.', 'ocs__description'));
  }
  for (const type of types) {
    const label = node('label', '', 'ocs__toggle');
    const input = node('input');
    input.type = 'checkbox';
    input.value = type;
    input.checked = selected.has(type);
    input.addEventListener('change', () => {
      if (input.checked) selected.add(type);
      else selected.delete(type);
    });
    label.append(input, ' ', type);
    container.append(label);
  }
}

function eventCard(event) {
  const card = node('article', '', 'ocs__card ocs__stack');
  const title = node('h3');
  const link = node('a', event.title);
  link.href = eventLink(event.id);
  title.append(link);
  const meta = node('p', '', 'ocs__caption');
  const when = node('time', timestamp(event.starts_at_utc, event.timezone));
  when.dateTime = event.starts_at_utc;
  meta.append(when, ' · ', event.location);
  const badges = node('p', '', 'ocs__links');
  badges.append(node('span', event.event_type, 'ocs__badge'));
  if (event.recommended) badges.append(node('span', 'Matches your interests', 'ocs__badge'));
  card.append(title, meta, badges, node('p', event.description, 'ocs__description'));
  return card;
}

function renderEvents(events) {
  const list = $('recommendations-list');
  list.replaceChildren(...events.map(eventCard));
  show($('recommendations-empty'), events.length === 0);
  $('recommendations-status').textContent = events.length
    ? `${events.length} upcoming ${events.length === 1 ? 'event' : 'events'} shown.`
    : '';
}

async function load() {
  $('recommendations-retry').hidden = true;
  $('recommendations-status').textContent = 'Loading recommendations…';
  try {
    const data = await communityRequest('/recommendations');
    show($('recommendations-error'), false);
    show($('recommendations-content'), true);
    renderInterests(data.types || [], data.interests || []);
    renderEvents(data.events || []);
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      showSignedOut();
      return;
    }
    show($('recommendations-content'), true);
    $('recommendations-status').textContent = 'Recommendations could not be loaded. Try again.';
    $('recommendations-retry').hidden = false;
  }
}

$('interest-form').addEventListener('submit', async event => {
  event.preventDefault();
  const status = $('interest-status');
  const button = event.currentTarget.querySelector('button[type="submit"]');
  button.disabled = true;
  status.textContent = 'Saving your interests…';
  try {
    await communityRequest('/recommendations', 'PUT', { interests: [...selected] });
    status.textContent = 'Interests saved.';
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      showSignedOut();
      return;
    }
    status.textContent = 'Could not save your interests. Try again.';
  } finally {
    button.disabled = false;
  }
  await load();
});
$('recommendations-retry').addEventListener('click', load);
load();
