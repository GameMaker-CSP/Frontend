// Pure helpers for the coding resources page, kept apart from the page so they can be tested in Node.

const words = value => String(value || '').toLowerCase();

// Keep a topic whole when its name or description matches; otherwise keep only its matching items.
export function filterResources(categories, query = '', topic = '') {
  const term = words(query).trim();
  return categories
    .filter(category => !topic || String(category.id) === String(topic))
    .map(category => {
      if (!term || words(category.category).includes(term) || words(category.description).includes(term)) return category;
      const items = category.items.filter(item => words(item.title).includes(term) || words(item.description).includes(term));
      return items.length ? {...category, items} : null;
    })
    .filter(Boolean);
}

export function countItems(categories) {
  return categories.reduce((total, category) => total + category.items.length, 0);
}

// Only web addresses and pages on this site become links; anything else is shown as plain text.
export function safeHref(url, baseurl = '') {
  const value = String(url || '').trim();
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('/') && !value.startsWith('//')) return baseurl + value;
  return null;
}

// What "Read to me" says for one topic card.
export function spokenTopic(category) {
  const lines = [category.category + '.'];
  if (category.description) lines.push(category.description);
  for (const item of category.items) lines.push(item.title + (item.description ? ': ' + item.description : '.'));
  return lines.join(' ');
}
