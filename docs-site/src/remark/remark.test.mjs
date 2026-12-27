// Checks the site's own steps in turning a page into HTML: notes (asides.js) and pictures
// (pictures.js). Each is given a small piece of a page, in the form remark reads it as.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import asides from './asides.js';
import pictures from './pictures.js';

const text = (value) => ({ type: 'text', value });
const paragraph = (...children) => ({ type: 'paragraph', children });
const quote = (...children) => ({ type: 'blockquote', children });
const page = (...children) => ({ type: 'root', children });

test('a GitHub alert becomes a note with a label in the site’s words', () => {
  const tree = page(quote(paragraph(text('[!TIP]\nThe line says "shuffled".'))));
  asides()(tree);
  const [note] = tree.children;
  assert.equal(note.data.hName, 'aside');
  assert.deepEqual(note.data.hProperties.className, ['aside', 'aside--tip']);
  assert.deepEqual(note.children[0].children, [text(asides.labels.TIP)]);
  assert.deepEqual(note.children[0].data.hProperties.className, ['aside__title']);
  assert.deepEqual(note.children[1].children, [text('The line says "shuffled".')]);
});

test('a note whose words start on the next paragraph loses its empty first one', () => {
  const tree = page(quote(paragraph(text('[!WARNING]')), paragraph(text('Easy to miss.'))));
  asides()(tree);
  const [note] = tree.children;
  assert.equal(note.children.length, 2);
  assert.deepEqual(note.children[1].children, [text('Easy to miss.')]);
});

test('every kind of alert has a label', () => {
  assert.deepEqual(Object.keys(asides.labels), ['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION']);
});

test('a plain quote stays a quote', () => {
  const tree = page(quote(paragraph(text('Somebody said this.'))));
  asides()(tree);
  assert.equal(tree.children[0].data, undefined);
  assert.equal(tree.children[0].children.length, 1);
});

// A picture as Docusaurus hands it on: an <img> whose src is the code that loads the file.
const img = (file, width, height) => ({
  type: 'mdxJsxTextElement',
  name: 'img',
  attributes: [
    { type: 'mdxJsxAttribute', name: 'alt', value: 'A picture' },
    { type: 'mdxJsxAttribute', name: 'src', value: { type: 'mdxJsxAttributeValueExpression', value: `require("!loader!${file}").default` } },
    { type: 'mdxJsxAttribute', name: 'width', value: String(width) },
    { type: 'mdxJsxAttribute', name: 'height', value: String(height) },
  ],
  children: [],
});
const valueOf = (node, name) => node.attributes.find((attribute) => attribute.name === name)?.value;

test('a picture is named by its file and set to the size it was taken at', () => {
  const light = img('./../img/taskbar-hover-light.webp#gh-light-mode-only', 1080, 72);
  const dark = img('./img/panel-dark.webp#gh-dark-mode-only', 600, 1080);
  pictures()(page(paragraph(light, text('\n'), dark)));
  assert.equal(valueOf(light, 'className'), 'shot shot--taskbar only-light');
  assert.deepEqual([valueOf(light, 'width'), valueOf(light, 'height')], ['720', '48']);
  assert.equal(valueOf(dark, 'className'), 'shot shot--panel only-dark');
  assert.deepEqual([valueOf(dark, 'width'), valueOf(dark, 'height')], ['400', '720']);
});

test('a drawing keeps its own size, and a picture from elsewhere is left alone', () => {
  const icon = img('./../img/tray-playing-light.svg#gh-light-mode-only', 64, 64);
  const other = img('./../panel.png', 800, 600);
  pictures()(page(paragraph(icon, other)));
  assert.equal(valueOf(icon, 'className'), 'shot shot--tray only-light');
  assert.equal(valueOf(icon, 'width'), '64');
  assert.equal(valueOf(other, 'className'), undefined);
  assert.equal(valueOf(other, 'width'), '800');
});

test('what a picture shows is read from its name', () => {
  assert.deepEqual(pictures.describe('img/settings-home-dark.webp'), { kind: 'settings', theme: 'dark', drawn: false });
  assert.deepEqual(pictures.describe('img/now-playing-shuffled-light.webp'), { kind: 'panel', theme: 'light', drawn: false });
  assert.equal(pictures.describe('img/logo.svg'), null);
});
