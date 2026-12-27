// Checks what the site works out about a page (src/tracks.js): its place in the track list, how
// long it takes to read, the sentence under its title, and what to say about when it changed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import tracks from './tracks.js';

const { changeOf, lede, minutes, plain, trackList } = tracks;

test('the track list is the menu in order, each page with its group', () => {
  const menu = [
    { type: 'category', label: 'Start', items: [{ type: 'doc', id: 'what-it-is', label: 'What it is' }] },
    { type: 'link', href: 'https://example.com', label: 'Elsewhere' },
    {
      type: 'category',
      label: 'The bar',
      items: [
        { type: 'doc', id: 'guide/bar', label: 'The bar on the taskbar' },
        { type: 'doc', id: 'guide/tray', label: 'The tray icon' },
      ],
    },
  ];
  assert.deepEqual(trackList(menu), [
    { id: 'what-it-is', label: 'What it is', part: 'Start' },
    { id: 'guide/bar', label: 'The bar on the taskbar', part: 'The bar' },
    { id: 'guide/tray', label: 'The tray icon', part: 'The bar' },
  ]);
});

test('plain words leave out pictures, addresses, tags and marks', () => {
  const page = 'Press <kbd>Esc</kbd> or see [the **tray**](tray.md).\n\n![The bar](img/bar-light.webp#gh-light-mode-only)';
  assert.equal(plain(page), 'Press Esc or see the tray.');
});

test('a page takes a minute for 200 words, and a picture counts once for its two files', () => {
  const words = (count) => Array.from({ length: count }, () => 'word').join(' ');
  const picture = '\n\n![A](a-light.webp#gh-light-mode-only)\n![A](a-dark.webp#gh-dark-mode-only)';
  assert.equal(minutes('# Short'), 1);
  assert.equal(minutes(words(400)), 2);
  assert.equal(minutes(words(400) + picture.repeat(2)), 2);
  assert.equal(minutes(words(400) + picture.repeat(3)), 3);
});

test('the sentence under the title is what the page is about', () => {
  assert.equal(lede('# The bar\n\nA slim strip on the [taskbar](x.md).\n\n## What it shows\n'), 'A slim strip on the taskbar.');
  assert.equal(lede('# The bar\r\n\r\nA slim strip.\r\n'), 'A slim strip.');
  assert.equal(lede('# The bar\n\n## What it shows\n\nWords.'), '');
  assert.equal(lede('No title here.'), '');
});

test('a page says which release last changed it', () => {
  const info = {
    newest: '0.3.0',
    changes: {
      '0.3.0': {
        'first.md': { release: '0.2.0', how: 'first' },
        'new.md': { release: '0.3.0', how: 'new' },
        'changed.md': { release: '0.3.0', how: 'changed' },
        'older.md': { release: '0.2.1', how: 'changed' },
      },
      '0.2.0': { 'first.md': { release: '0.2.0', how: 'first' } },
      next: {
        'new.md': { release: null, how: 'new' },
        'changed.md': { release: null, how: 'changed' },
      },
    },
  };
  assert.deepEqual(changeOf(info, '0.3.0', 'first.md'), { changed: 'The same since 0.2.0' });
  assert.deepEqual(changeOf(info, '0.2.0', 'first.md'), {});
  assert.deepEqual(changeOf(info, '0.3.0', 'new.md'), { mark: '0.3', changed: 'New in 0.3.0' });
  assert.deepEqual(changeOf(info, '0.3.0', 'changed.md'), { mark: '0.3', changed: 'Last changed in 0.3.0' });
  assert.deepEqual(changeOf(info, '0.3.0', 'older.md'), { changed: 'Last changed in 0.2.1' });
  assert.deepEqual(changeOf(info, 'next', 'new.md'), { mark: 'Next', changed: 'New here, and in no release yet' });
  assert.deepEqual(changeOf(info, 'next', 'changed.md'), { mark: 'Next', changed: 'Changed since 0.3.0, in no release yet' });
  assert.deepEqual(changeOf(info, '0.3.0', 'missing.md'), {});
  assert.deepEqual(changeOf(null, 'current', 'first.md'), {});
});
