import {baseurl, pythonURI, fetchOptions} from '../api/config.js';
import {countItems, filterResources, safeHref, spokenTopic} from './resource-model.mjs';
import {readAloudButton} from './read-aloud.mjs';

const $ = id => document.getElementById(id);
const list = $('resource-list');
const search = $('resource-search');
const topics = $('resource-topics');
const count = $('resource-count');
const empty = $('resource-empty');
const admin = $('resource-admin');
const form = $('resource-form');
const saveButton = $('resource-save');
const cancelButton = $('resource-cancel');
const adminStatus = $('resource-admin-status');
const api = pythonURI + '/api/resources';

let categories = JSON.parse($('resource-fallback').textContent);
let topic = new URL(location.href).searchParams.get('topic') || '';
let isAdmin = false;
let editing = null;

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (className) element.className = className;
  return element;
}

function button(text, action, className = 'ocs__btn', label) {
  const element = node('button', text, className);
  element.type = 'button';
  if (label) element.setAttribute('aria-label', label);
  element.addEventListener('click', action);
  return element;
}

async function send(path, method, body) {
  const response = await fetch(api + path, {...fetchOptions, method, cache: 'no-store',
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(12000)});
  const data = await response.json().catch(() => null);
  if (!response.ok) throw Object.assign(new Error(data?.message || `Request failed (${response.status}).`), {status: response.status});
  return data;
}

function title(category) {
  return (category.icon ? category.icon + ' ' : '') + category.category;
}

function renderTopics() {
  const choices = [{id: '', label: 'All topics'}, ...categories.map(category => ({id: String(category.id), label: title(category)}))];
  if (topic && !choices.some(choice => choice.id === topic)) topic = '';
  topics.replaceChildren(...choices.map(choice => {
    const pressed = choice.id === topic;
    const element = button(choice.label, () => {
      topic = choice.id;
      const url = new URL(location.href);
      if (topic) url.searchParams.set('topic', topic); else url.searchParams.delete('topic');
      history.replaceState(history.state, '', url);
      render();
    }, 'ocs__btn' + (pressed ? ' fill' : ''));
    element.setAttribute('aria-pressed', String(pressed));
    return element;
  }));
  $('resource-topic-names').replaceChildren(...categories.map(category => new Option(category.category)));
}

function itemRow(category, item) {
  const row = node('li', '', 'ocs__stack');
  const href = safeHref(item.url, baseurl);
  const name = href ? node('a', item.title) : node('strong', item.title);
  if (href) name.href = href;
  row.append(name);
  if (item.description) row.append(node('span', item.description, 'ocs__caption'));
  if (isAdmin) {
    const tools = node('div', '', 'ocs__links');
    tools.append(
      button('Edit', () => startEdit(category, item), 'ocs__btn', `Edit ${item.title}`),
      button('Remove', () => remove(`/${item.id}`, `Remove "${item.title}" from ${category.category}?`), 'ocs__btn alert-red', `Remove ${item.title}`));
    row.append(tools);
  }
  return row;
}

function topicEditor(card, category) {
  const editor = node('form', '', 'ocs__stack');
  const field = (label, name, value, limit) => {
    const wrap = node('label', label, 'ocs__field');
    const input = node('input', '', 'ocs__input');
    Object.assign(input, {name, value: value || '', maxLength: limit});
    wrap.append(input);
    return wrap;
  };
  editor.append(field('Topic name', 'category', category.category, 120),
    field('Topic description', 'description', category.description, 400),
    field('Icon (one emoji)', 'icon', category.icon, 16));
  const actions = node('div', '', 'ocs__links');
  actions.append(node('button', 'Save topic', 'ocs__btn fill'), button('Cancel', () => render()));
  editor.append(actions);
  editor.addEventListener('submit', async event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(editor));
    await change(() => send(`/categories/${category.id}`, 'PUT', data), 'Topic saved.');
  });
  card.replaceChildren(editor);
  editor.elements.category.focus();
}

function card(category) {
  const section = node('section', '', 'ocs__card ocs__stack');
  const headingId = 'resource-topic-' + category.id;
  section.setAttribute('aria-labelledby', headingId);
  const heading = node('h2', title(category));
  heading.id = headingId;
  section.append(heading);
  if (category.description) section.append(node('p', category.description, 'ocs__description'));
  const items = node('ul', '', 'ocs__stack');
  items.append(...category.items.map(item => itemRow(category, item)));
  section.append(items);
  const actions = node('div', '', 'ocs__links');
  actions.append(readAloudButton(() => spokenTopic(category)));
  if (isAdmin) {
    actions.append(
      button('Edit topic', () => topicEditor(section, category), 'ocs__btn', `Edit topic ${category.category}`),
      button('↑', () => change(() => send(`/categories/${category.id}/move`, 'PUT', {direction: 'up'}), 'Topic moved up.'), 'ocs__btn', `Move ${category.category} up`),
      button('↓', () => change(() => send(`/categories/${category.id}/move`, 'PUT', {direction: 'down'}), 'Topic moved down.'), 'ocs__btn', `Move ${category.category} down`),
      button('Remove topic', () => remove(`/categories/${category.id}`, `Remove the whole "${category.category}" topic and all ${category.items.length} resources in it?`), 'ocs__btn alert-red', `Remove topic ${category.category}`));
  }
  section.append(actions);
  return section;
}

// Separate columns like the NCSNCF directory: each topic card goes into the shortest column,
// so cards keep their own height instead of lining up in rows. Only existing OCS classes are used.
const tablet = matchMedia('(min-width: 48rem)');
const wide = matchMedia('(min-width: 70rem)');
const columnCount = () => wide.matches ? 3 : tablet.matches ? 2 : 1;

function placeInColumns(cards) {
  const count = columnCount();
  list.className = count > 1 ? `ocs__grid cols-${count}` : 'ocs__stack';
  if (count === 1) { list.replaceChildren(...cards); return; }
  const stacks = Array.from({length: count}, () => node('div', '', 'ocs__stack'));
  list.replaceChildren(...stacks.map(stack => { const column = node('div'); column.append(stack); return column; }));
  for (const item of cards) {
    const shortest = stacks.reduce((best, stack) => stack.offsetHeight < best.offsetHeight ? stack : best);
    shortest.append(item);
  }
}

function render() {
  renderTopics();
  const shown = filterResources(categories, search.value, topic);
  placeInColumns(shown.map(card));
  empty.hidden = shown.length > 0;
  const total = countItems(shown);
  count.textContent = `${total} resource${total === 1 ? '' : 's'} in ${shown.length} topic${shown.length === 1 ? '' : 's'}`;
}

function resetForm() {
  editing = null;
  form.reset();
  saveButton.textContent = 'Add resource';
  cancelButton.hidden = true;
  $('resource-admin-heading').textContent = 'Add a resource';
}

function startEdit(category, item) {
  editing = item.id;
  form.elements.category.value = category.category;
  form.elements.title.value = item.title;
  form.elements.url.value = item.url;
  form.elements.description.value = item.description || '';
  saveButton.textContent = 'Save changes';
  cancelButton.hidden = false;
  $('resource-admin-heading').textContent = `Edit "${item.title}"`;
  admin.scrollIntoView({block: 'start'});
  form.elements.title.focus();
}

async function change(request, message) {
  adminStatus.textContent = 'Saving…';
  try {
    categories = await request();
    adminStatus.textContent = message;
    render();
    return true;
  } catch (error) {
    adminStatus.textContent = error.status === 403 ? 'Only admins can change resources.' :
      error.status === 401 ? 'Sign in again to change resources.' : error.message;
    if (!admin.hidden) admin.scrollIntoView({block: 'nearest'});
    return false;
  }
}

function remove(path, question) {
  if (confirm(question)) change(() => send(path, 'DELETE'), 'Removed.');
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  const saved = editing
    ? await change(() => send(`/${editing}`, 'PUT', data), 'Changes saved.')
    : await change(() => send('', 'POST', data), `Added "${data.title}".`);
  if (saved) resetForm();
});
cancelButton.addEventListener('click', () => { resetForm(); adminStatus.textContent = ''; });
search.addEventListener('input', render);
for (const query of [tablet, wide]) query.addEventListener('change', render);
$('resource-clear').addEventListener('click', () => { search.value = ''; topic = ''; render(); search.focus(); });

render();

try {
  const live = await send('', 'GET');
  if (Array.isArray(live) && live.length) { categories = live; render(); }
} catch { /* The starter list stays on screen when the server can't be reached. */ }

try {
  await send('/access', 'GET');
  isAdmin = true;
  admin.hidden = false;
  render();
} catch { /* Visitors and members only see the list. */ }
