const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const routes = ['index.html', ...['events', 'events/detail', 'announcements', 'gallery', 'contact', 'locations'].map(route => `${route}/index.html`)];

test('community routes render one title, valid section targets, and working local links', () => {
  for (const route of routes) {
    const html = read(`_site/${route}`);
    const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)[1];
    assert.equal((main.match(/<h1\b/g) || []).length, 1, route);
    const ids = [...main.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
    assert.equal(new Set(ids).size, ids.length, `${route}: duplicate IDs`);
    for (const [, label] of main.matchAll(/aria-labelledby="([^"]+)"/g)) assert.ok(ids.includes(label), `${route}: missing ${label}`);
    for (const [, href] of main.matchAll(/\bhref="([/#][^"]*)"/g)) {
      const url = new URL(href, `http://localhost/${route}`);
      const target = path.join(root, '_site', url.pathname);
      const file = [target, `${target}.html`, path.join(target, 'index.html')].find(p => fs.existsSync(p) && fs.statSync(p).isFile());
      assert.ok(file, `${route}: missing ${href}`);
      if (url.hash) assert.ok(fs.readFileSync(file, 'utf8').includes(`id="${url.hash.slice(1)}"`), `${route}: missing anchor ${href}`);
    }
  }
});

test('homepage places the next event and photo gallery above four shortcuts', () => {
  const html = read('_site/index.html');
  const hero = html.slice(html.indexOf('<section id="home"'), html.indexOf('aria-label="Explore UESL"'));
  assert.match(hero, /id="next-event-card"[^>]*data-events-url="\/events\/"[\s\S]*data-photo-carousel/);
  assert.doesNotMatch(hero, /href="\/play\//);
  const hub = html.match(/<nav[^>]+aria-label="Explore UESL"[\s\S]*?<\/nav>/)[0];
  assert.deepEqual([...hub.matchAll(/href="([^"]+)"/g)].map(([, href]) => href),
    ['/events/', '/gallery/', '/play/', '/contact/']);
});

test('event and contact empty states do not promise registrations or message delivery', () => {
  const calendar = read('_site/events/index.html');
  assert.match(calendar, /id="uesl-calendar"/);
  assert.doesNotMatch(calendar, /data-event-feed="upcoming"|data-calendar-view/);
  assert.match(calendar, /id="calendar-type"/);
  assert.match(calendar, /id="event-grid"/);
  assert.match(calendar, /id="next-gathering"/);
  const contact = read('_site/contact/index.html');
  assert.match(contact, /https:\/\/www.unifiedesl.com\/#contact/);
  assert.doesNotMatch(contact, /formspree|novalidate/);
  assert.match(contact, /Nothing is sent or stored here/);
  assert.doesNotMatch(read('_layouts/uesl.html'), /Subscribed!|Newsletter no-op/);
});

test('new community markup uses existing shared styles without inline CSS', () => {
  assert.match(read('_site/assets/css/ocs.css'), /\.ocs__card\s*\{/, 'Use the Gemfile.local build; the old Sass toolchain ships uncompiled @use rules.');
  for (const name of ['home', 'events', 'event-detail', 'announcements', 'gallery', 'contact', 'locations']) {
    const source = read(`pages/uesl-${name}.html`);
    assert.doesNotMatch(source, /<style\b|\sstyle=|<link[^>]+\.css/);
    assert.match(source, /ocs__/);
  }
});

test('homepage rotation uses the community gallery photos with one featured slide and matching captions', () => {
  const gallery = read('_site/gallery/index.html');
  const home = read('_site/index.html');
  const photos = JSON.parse(read('_data/uesl_gallery.json'));
  const carousel = home.match(/<section\b[^>]*data-photo-carousel[^>]*>[\s\S]*?<\/section>/)[0];
  const template = carousel.match(/<template data-photo-slides>([\s\S]*?)<\/template>/);
  const slides = [...carousel.matchAll(/<figure[\s\S]*?<\/figure>/g)].map(([figure]) => figure);
  assert.match(carousel, /href="\/gallery\/"/);
  assert.doesNotMatch(carousel, /<button\b/);
  assert.equal(slides.length, photos.length);
  assert.equal((carousel.replace(template[0], '').match(/data-photo-open/g) || []).length, 1);
  assert.equal((template[1].match(/data-photo-open/g) || []).length, photos.length - 1);
  for (const photo of photos) {
    const collection = gallery.match(new RegExp(`<section[^>]+id="${photo.collection.toLowerCase().replaceAll(' ', '-')}"[\\s\\S]*?</section>`))[0];
    const figure = [...collection.matchAll(/<figure[\s\S]*?<\/figure>/g)].find(([content]) => content.includes(photo.image))[0];
    const slide = slides.find(markup => markup.includes(photo.image));
    assert.ok(slide, `Missing carousel photo: ${photo.id}`);
    for (const markup of [figure, slide]) {
      assert.ok(markup.includes(photo.image));
      assert.ok(markup.includes(`<strong>${photo.title}</strong>`));
      assert.ok(markup.includes(`<p data-photo-description>${photo.alt}</p>`));
      assert.ok(!markup.includes(photo.source));
      if (photo.location) assert.ok(!markup.includes(photo.location));
      if (photo.context) assert.ok(markup.includes(photo.context));
      assert.match(markup, /srcset=/);
      assert.match(markup, /data-photo-failed hidden/);
    }
  }
});

test('event details include an album and discussion, and staff upload stays hidden until authorized', () => {
  const event = read('_site/events/detail/index.html');
  const staff = read('_site/events/index.html').match(/<template id="chat-event-template">([\s\S]*?)<\/template>/)[1];
  assert.match(read('_site/events/photos/manage/index.html'), /url=\/events\/\?chat=event/);
  assert.ok(event.indexOf('id="event-info"') < event.indexOf('id="event-photos"'));
  assert.ok(event.indexOf('id="event-photos"') < event.indexOf('id="discussion"'));
  assert.match(event, /<dialog[^>]+id="photo-viewer"[\s\S]*?<form method="dialog"/);
  assert.match(event, /id="discussion-login"[\s\S]*?<a href="\/login"/);
  assert.match(staff, /id="manager"[^>]*hidden/);
  for (const field of ['image', 'caption', 'alt', 'credit', 'permission', 'approved']) {
    assert.match(staff, new RegExp(`name="${field}"[^>]*required`));
  }
  assert.match(staff, /<progress[^>]+id="upload-progress"/);
});

test('announcements, gallery, and events retain complete data records', () => {
  for (const notice of JSON.parse(read('_data/uesl_announcements.json'))) {
    assert.ok(notice.starts_on <= notice.ends_on);
    assert.match(notice.verified_on, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(new URL(notice.source).hostname, 'www.unifiedesl.com');
    assert.ok(read('_site/announcements/index.html').includes(notice.title));
  }
  for (const photo of JSON.parse(read('_data/uesl_gallery.json'))) {
    assert.equal(new URL(photo.image).hostname, 'images.squarespace-cdn.com');
    assert.equal(new URL(photo.source).hostname, 'www.unifiedesl.com');
    assert.ok(photo.alt.length > 20 && photo.width > 0 && photo.height > 0);
  }
  for (const event of JSON.parse(read('_data/uesl_events.json'))) {
    for (const field of ['title', 'starts_at', 'ends_on', 'when', 'location', 'description', 'url']) assert.ok(event[field], `Missing ${field}`);
    assert.equal(new URL(event.url).protocol, 'https:');
    assert.ok(!Number.isNaN(Date.parse(event.starts_at)));
    assert.match(event.ends_on, /^\d{4}-\d{2}-\d{2}$/);
  }
});
