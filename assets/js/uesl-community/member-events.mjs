import { communityRequest } from './community.mjs';
import { eventLink, node, timestamp } from './event-api.mjs';

function attendanceLabel(entry) {
  if (entry?.checked_in) return 'Checked in by staff';
  if (entry?.attending) return 'RSVP confirmed';
  return 'No RSVP yet';
}

export function mountRsvp(event) {
  const action = document.getElementById('rsvp-action');
  const retry = document.getElementById('rsvp-retry');
  const signin = document.getElementById('rsvp-signin');
  const history = document.getElementById('rsvp-history');
  const status = document.getElementById('rsvp-status');
  let entry;

  function display() {
    const ended = Date.parse(event.ends_at_utc) <= Date.now();
    const closed = ended || event.state !== 'published';
    status.textContent = closed
      ? `${attendanceLabel(entry)}. ${ended ? 'This event has ended.' : 'This event was cancelled.'}`
      : `${attendanceLabel(entry)}.`;
    action.textContent = entry?.attending ? 'Cancel my RSVP' : 'RSVP for this event';
    action.hidden = closed || !!entry?.checked_in;
    action.disabled = false;
    retry.hidden = signin.hidden = true;
    history.hidden = false;
  }

  function failed(error) {
    action.hidden = true;
    const signedOut = error.status === 401;
    signin.hidden = !signedOut;
    retry.hidden = signedOut;
    history.hidden = signedOut;
    status.textContent = signedOut ? 'Sign in to see your RSVP.' : 'Your RSVP could not be confirmed. Check again before changing it.';
  }

  async function load() {
    retry.hidden = true;
    status.textContent = 'Checking your RSVP…';
    try {
      const rows = await communityRequest('/my-events');
      entry = rows.find(row => row.event.id === event.id);
      display();
    } catch (error) { failed(error); }
  }

  action.onclick = async () => {
    action.disabled = true;
    status.textContent = 'Saving your RSVP…';
    try {
      entry = await communityRequest(`/events/${event.id}/rsvp`, 'PUT', {attending: !entry?.attending});
      display();
      if (!entry.attending) status.textContent = 'Your RSVP has been cancelled.';
    } catch (error) { failed(error); }
  };
  retry.onclick = load;
  load();
}

export function mountMyEvents() {
  const status = document.getElementById('my-events-status');
  const list = document.getElementById('my-events-list');
  const retry = document.getElementById('my-events-retry');

  async function load() {
    retry.hidden = true;
    status.textContent = 'Loading your gatherings…';
    list.replaceChildren();
    try {
      const rows = await communityRequest('/my-events');
      status.textContent = rows.length ? '' : 'When you RSVP to a gathering, you’ll find it here.';
      const now = Date.now();
      const upcoming = rows.filter(({event}) => Date.parse(event.ends_at_utc) > now);
      const past = rows.filter(({event}) => Date.parse(event.ends_at_utc) <= now);
      for (const [heading, entries] of [['Upcoming', upcoming.reverse()], ['Past gatherings', past]]) {
        if (!entries.length) continue;
        const group = node('ul', '', 'ocs__stack');
        for (const entry of entries) {
          const {event} = entry;
          const item = node('li', '', 'ocs__stack');
          const link = node('a', event.title);
          link.href = eventLink(event.id);
          const label = event.state === 'cancelled' ? 'Event cancelled' : attendanceLabel(entry);
          item.append(link, node('span', `${timestamp(event.starts_at_utc, event.timezone)} · ${event.location} · ${label}`));
          group.append(item);
        }
        list.append(node('h3', heading), group);
      }
    } catch (error) {
      status.textContent = error.status === 401 ? 'Sign in again to see your gatherings.' : 'Your gatherings could not be loaded.';
      retry.hidden = false;
    }
  }
  retry.onclick = load;
  load();
}
