import { button, eventLink, isEventId, node, request, timestamp, upload } from './event-api.mjs';
import { communityRequest } from './community.mjs';
import { mountPhotoViewer, photoFigure } from './photo-gallery.mjs';

const $ = id => document.getElementById(id);
const select = $('managed-event');
const status = $('manager-status');
const access = $('manager-access');
const albumStatus = $('managed-album-status');
const gallery = $('managed-album');
const uploadForm = $('upload-photo');
const createForm = $('create-event');
const progress = $('upload-progress');
const uploadStatus = $('upload-status');
const fields = createForm.elements;
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
$('device-zone').textContent = localZone;
let events = [];
let rosterGeneration = 0;
let album = null;
let busy = false;
let generation = 0;
mountPhotoViewer(gallery, $('chat-photo-viewer'));

function setBusy(value) {
  busy = value;
  $('manager').querySelectorAll('button, input, select, textarea').forEach(control => {
    control.disabled = value || control.dataset.unavailable === 'true';
  });
}

async function initialise(preferred) {
  $('manager-retry').hidden = true;
  $('manager-login').hidden = true;
  access.textContent = 'Checking staff access…';
  try {
    const all = [];
    let page = 1, records;
    do {
      records = await communityRequest('/staff/events?page=' + page++);
      all.push(...records);
    } while (records.length === 50);
    const series = await communityRequest('/series');
    fields.series_id.replaceChildren(new Option('One-time gathering', ''));
    for (const item of series) fields.series_id.add(new Option(item.title, item.id));
    events = all;
    select.replaceChildren(new Option('Create a new event', ''));
    for (const event of events) {
      select.add(new Option(`${event.title} — ${timestamp(event.starts_at_utc, event.timezone)} (${event.state})`, event.id));
    }
    select.value = events.some(event => String(event.id) === String(preferred)) ? String(preferred) : '';
    $('manager').hidden = false;
    access.textContent = events.length ? '' : 'No events yet. Create a draft to begin.';
    await showSelection();
  } catch (error) {
    $('manager').hidden = true;
    $('manager-login').hidden = error.status !== 401;
    $('manager-retry').hidden = [401, 403].includes(error.status);
    access.textContent = error.status === 401 ? 'Sign in to manage events.' :
      error.status === 403 ? 'Only UESL staff can manage events.' : 'Could not verify staff access. Try again.';
  }
}

async function loadAlbum() {
  const current = ++generation;
  const id = select.value;
  const event = events.find(item => String(item.id) === id);
  album = null;
  $('manage-album').hidden = !event;
  $('view-managed-event').hidden = !event || event.state === 'draft';
  $('publish-managed-event').hidden = event?.state !== 'draft';
  gallery.replaceChildren();
  if (!event) return;
  $('view-managed-event').href = `${eventLink(id)}#event-photos`;
  albumStatus.textContent = 'Loading photos…';
  try {
    const result = await request(`/${id}/photos/manage`);
    if (generation !== current) return;
    album = result;
    renderAlbum();
  } catch (error) {
    if (generation !== current) return;
    albumStatus.textContent = error.message || 'Could not load the gallery.';
    gallery.append(button('Retry photos', loadAlbum));
  }
}

function renderAlbum() {
  gallery.replaceChildren();
  albumStatus.textContent = album.photos.length ? `${album.photos.length} photos.` : 'No photos for this event yet.';
  album.photos.forEach((photo, index) => {
    const cover = album.cover_id === photo.id;
    const container = node('div', '', 'ocs__stack');
    const actions = node('div', '', 'ocs__links');
    const coverButton = button(cover ? 'Clear cover' : 'Set as cover', () => arrange(photo.id, 'cover'), 'ocs__btn accent');
    const earlier = button('Move earlier', () => arrange(photo.id, -1));
    const later = button('Move later', () => arrange(photo.id, 1));
    earlier.dataset.unavailable = String(index === 0);
    later.dataset.unavailable = String(index === album.photos.length - 1);
    const remove = button('Remove photo', () => deletePhoto(photo), 'ocs__btn alert-red');
    for (const [action, control] of Object.entries({ cover: coverButton, earlier, later, remove })) {
      control.dataset.action = action;
      control.setAttribute('aria-label', `${control.textContent}: ${photo.caption}`);
    }
    actions.append(coverButton, earlier, later, remove);
    container.dataset.photoId = photo.id;
    container.append(node('p', `${index + 1}. ${cover ? 'Cover photo' : 'Gallery photo'}`, 'ocs__badge'),
      photoFigure(photo), node('p', `Permission: ${photo.permission}`, 'ocs__caption'), photoEditor(photo), actions);
    gallery.append(container);
  });
  setBusy(busy);
}

function photoEditor(photo) {
  const details = node('details', '', 'ocs__stack');
  const form = node('form', '', 'ocs__stack');
  const feedback = node('p');
  feedback.setAttribute('role', 'status');
  for (const key of ['caption', 'alt', 'credit']) {
    const label = uploadForm.elements[key].closest('label').cloneNode(true);
    label.querySelector('[name]').value = photo[key];
    form.append(label);
  }
  const save = node('button', 'Save photo details', 'ocs__btn');
  save.type = 'submit';
  form.append(save, feedback);
  details.append(node('summary', 'Edit photo details'), form);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    try {
      await communityRequest('/photos/' + photo.id, 'PATCH', data);
      status.textContent = 'Photo details saved.';
      await loadAlbum();
      gallery.querySelector(`[data-photo-id="${photo.id}"] summary`)?.focus();
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      setBusy(false);
    }
  });
  return details;
}

async function arrange(photoId, action) {
  if (busy || !album) return;
  const order = album.photos.map(photo => photo.id);
  const i = order.indexOf(photoId);
  const cover = action === 'cover' ? (album.cover_id === photoId ? null : photoId) : album.cover_id;
  if (action !== 'cover') [order[i], order[i + action]] = [order[i + action], order[i]];
  setBusy(true);
  status.textContent = 'Saving gallery…';
  const focusAction = action === 'cover' ? 'cover' : action === -1 ? 'earlier' : 'later';
  try {
    await request(`/${select.value}/photos`, 'PUT', { order, cover_id: cover });
    status.textContent = action === 'cover' ? 'Cover updated.' : 'Photo order saved.';
    await loadAlbum();
  } catch (error) {
    status.textContent = error.message;
    if (error.status === 409) await loadAlbum();
  } finally {
    setBusy(false);
    const photo = gallery.querySelector(`[data-photo-id="${photoId}"]`);
    const target = photo?.querySelector(`[data-action="${focusAction}"]`);
    (target && !target.disabled ? target : photo?.querySelector('[data-action="cover"]') || select).focus();
  }
}

async function deletePhoto(photo) {
  if (busy || !window.confirm(`Remove this photo from the event? “${photo.caption}”`)) return;
  setBusy(true);
  status.textContent = 'Removing photo…';
  try {
    await request(`/${select.value}/photos/${photo.id}`, 'DELETE');
    status.textContent = 'Photo removed.';
    await loadAlbum();
  } catch (error) {
    status.textContent = error.message;
  } finally {
    setBusy(false);
    select.focus();
  }
}

function deviceTime(utc) {
  const date = new Date(utc);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

async function showSelection() {
  const event = events.find(item => String(item.id) === select.value);
  createForm.reset();
  $('editor').open = !event;
  $('editor-label').textContent = event ? 'Edit event details' : 'Create an event draft';
  $('save-event').textContent = event ? 'Save changes' : 'Save draft';
  $('event-preview').hidden = !event;
  $('event-roster').hidden = !event || event.state === 'draft';
  if (event) {
    for (const key of ['title', 'location', 'description', 'timezone', 'event_type']) fields[key].value = event[key];
    fields.series_id.value = event.series_id ?? '';
    fields.starts_at.value = deviceTime(event.starts_at_utc);
    fields.ends_at.value = deviceTime(event.ends_at_utc);
    $('preview-title').textContent = event.title;
    $('preview-series').textContent = [event.event_type, fields.series_id.selectedOptions[0]?.textContent].filter(Boolean).join(' · ');
    $('preview-location').textContent = event.location;
    $('preview-description').textContent = event.description;
    $('preview-when').textContent = timestamp(event.starts_at_utc, event.timezone) + ' – ' + timestamp(event.ends_at_utc, event.timezone);
    $('preview-state').textContent = event.state === 'draft' ? 'Draft preview' : event.state;
    $('cancel-event').hidden = event.state !== 'published';
  }
  await Promise.all([loadAlbum(), loadRoster()]);
}

async function loadRoster() {
  const current = ++rosterGeneration;
  const id = select.value;
  const list = $('roster-list'), count = $('roster-count');
  list.replaceChildren();
  if ($('event-roster').hidden) return;
  count.textContent = 'Loading guest list…';
  try {
    const rows = await communityRequest('/events/' + id + '/roster');
    if (current !== rosterGeneration) return;
    count.textContent = rows.length
      ? rows.filter(row => row.attending).length + ' attending · ' + rows.filter(row => row.checked_in).length + ' checked in'
      : 'No guests have responded yet.';
    for (const row of rows) {
      const card = node('div', '', 'ocs__links');
      const label = row.checked_in ? 'Undo check-in' : 'Check in';
      const control = button(label, async () => {
        if (busy) return;
        setBusy(true);
        try {
          await communityRequest('/events/' + id + '/roster/' + row.user_id, 'PUT', {checked_in: !row.checked_in});
          await loadRoster();
          status.textContent = row.name + (row.checked_in ? ' check-in removed.' : ' checked in.');
        } catch (error) {
          status.textContent = error.message;
        } finally {
          setBusy(false);
          list.querySelector('[data-guest="' + row.user_id + '"]')?.focus();
        }
      });
      control.dataset.guest = row.user_id;
      control.setAttribute('aria-label', label + ' for ' + row.name);
      card.append(node('strong', row.name), node('span', row.attending ? 'RSVP: attending' : 'RSVP: cancelled'),
        node('span', row.checked_in ? 'Checked in' : 'Not checked in'), control);
      list.append(card);
    }
    setBusy(busy);
  } catch (error) {
    if (current === rosterGeneration) count.textContent = error.message;
  }
}
$('refresh-roster').addEventListener('click', loadRoster);

select.addEventListener('change', () => {
  uploadForm.reset();
  uploadStatus.textContent = '';
  status.textContent = '';
  showSelection();
});
$('new-event').addEventListener('click', () => {
  select.value = '';
  select.dispatchEvent(new Event('change'));
  fields.title.focus();
});
$('manager-retry').addEventListener('click', () => initialise(select.value));

async function changeState(state) {
  const publish = state === 'published';
  if (busy || !window.confirm(publish ? 'Publish the saved event details and its approved photos?' : 'Cancel this gathering? Visitors will see that it was cancelled.')) return;
  const id = select.value;
  setBusy(true);
  try {
    await communityRequest('/events/' + id, 'PATCH', { state });
    status.textContent = publish ? 'Event published.' : 'Event cancelled.';
    await initialise(id);
    document.dispatchEvent(new Event('uesl-community-updated'));
  } catch (error) {
    status.textContent = error.message;
  } finally {
    setBusy(false);
    select.focus();
  }
}
$('publish-managed-event').addEventListener('click', () => changeState('published'));
$('cancel-event').addEventListener('click', () => changeState('cancelled'));

$('create-series').addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const form = event.currentTarget;
  const title = form.elements.title.value.trim();
  setBusy(true);
  try {
    const result = await communityRequest('/series', 'POST', {title});
    fields.series_id.add(new Option(result.title, result.id));
    fields.series_id.value = result.id;
    form.reset();
    form.closest('details').open = false;
    status.textContent = 'Series selected. Save the event to attach it.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    setBusy(false);
  }
});

createForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy) return;
  const id = select.value;
  const data = Object.fromEntries(new FormData(createForm));
  const start = new Date(data.starts_at), end = new Date(data.ends_at);
  if (!(end > start)) {
    status.textContent = 'Choose an end time after the start.';
    fields.ends_at.focus();
    return;
  }
  data.starts_at_utc = start.toISOString();
  data.ends_at_utc = end.toISOString();
  delete data.starts_at;
  delete data.ends_at;
  data.series_id = data.series_id ? Number(data.series_id) : null;
  setBusy(true);
  status.textContent = 'Saving event…';
  try {
    const result = await communityRequest(id ? '/events/' + id : '/events', id ? 'PATCH' : 'POST', data);
    status.textContent = id ? 'Event details saved.' : 'Draft saved. Review the details before publishing.';
    await initialise(result.id);
    document.dispatchEvent(new Event('uesl-community-updated'));
  } catch (error) {
    status.textContent = error.message;
  } finally {
    setBusy(false);
    if (!$('editor').open) select.focus();
  }
});

uploadForm.addEventListener('submit', async event => {
  event.preventDefault();
  const id = select.value;
  if (busy || !isEventId(id)) return;
  const data = new FormData(uploadForm);
  if (data.get('image').size > 4 * 1024 * 1024) {
    uploadStatus.textContent = 'Choose an image no larger than 4 MB.';
    return;
  }
  setBusy(true);
  progress.removeAttribute('value');
  progress.hidden = false;
  uploadStatus.textContent = 'Uploading…';
  try {
    await upload(id, data, fraction => {
      if (fraction !== null) progress.value = fraction;
      uploadStatus.textContent = fraction === 1 ? 'Upload sent. Waiting for the server to confirm…' :
        fraction === null ? 'Uploading…' : `Uploading… ${Math.floor(fraction * 100)}%`;
    });
    uploadForm.reset();
    uploadStatus.textContent = 'Photo saved.';
    document.dispatchEvent(new Event('uesl-community-updated'));
    await loadAlbum();
  } catch (error) {
    uploadStatus.textContent = error.message;
  } finally {
    progress.hidden = true;
    setBusy(false);
  }
});

export async function openEventTools(title, mode) {
  $('manager').hidden = true;
  await initialise();
  if ($('manager').hidden) return;
  if (mode === 'photo') {
    $('editor').open = false;
    access.textContent = 'Choose an event to update its album.';
    select.focus();
  } else {
    fields.title.value = title;
    fields.title.focus();
  }
}
