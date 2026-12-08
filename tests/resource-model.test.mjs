import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {countItems, filterResources, safeHref, spokenTopic} from '../assets/js/uesl-community/resource-model.mjs';

const starter = JSON.parse(readFileSync(new URL('../_data/uesl_resources.json', import.meta.url)));

test('the starter list has organized topics, each with resources', () => {
  assert.ok(starter.length >= 5);
  for (const topic of starter) {
    assert.ok(topic.category && topic.description && topic.items.length > 0, topic.category);
    for (const item of topic.items) assert.ok(safeHref(item.url), item.url);
  }
});

test('search keeps a whole topic when the topic matches, otherwise only matching resources', () => {
  const blocks = filterResources(starter, 'start with blocks');
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].items.length, starter.find(t => t.category === 'Start with blocks').items.length);
  const screen = filterResources(starter, 'SCREEN READER');
  assert.ok(countItems(screen) >= 3);
  assert.ok(screen.every(topic => topic.category.toLowerCase().includes('screen reader') ||
    topic.items.every(item => (item.title + item.description).toLowerCase().includes('screen reader'))));
  assert.deepEqual(filterResources(starter, 'zzzz-no-match'), []);
});

test('choosing a topic shows only that topic', () => {
  const games = starter.find(t => t.category === 'Make your own games');
  assert.deepEqual(filterResources(starter, '', games.id).map(t => t.category), ['Make your own games']);
  assert.equal(countItems(filterResources(starter, '', '')), countItems(starter));
});

test('only web addresses and pages on this site become links', () => {
  assert.equal(safeHref('https://scratch.mit.edu/'), 'https://scratch.mit.edu/');
  assert.equal(safeHref('/play/', '/base'), '/base/play/');
  assert.equal(safeHref('javascript:alert(1)'), null);
  assert.equal(safeHref('//evil.example'), null);
});

test('read to me says the topic, each resource and what it is for', () => {
  const text = spokenTopic({category: 'Games', description: 'Make games.', items: [
    {title: 'Scratch', description: 'Snap blocks together.'}, {title: 'GDevelop', description: ''}]});
  assert.equal(text, 'Games. Scratch. Snap blocks together. GDevelop.');
});
