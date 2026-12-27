// Checks scripts/versions.mjs on a made-up repository with releases of its own: which tags are
// versions, what each one's docs and menu hold, and which release last changed a page.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const site = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = mkdtempSync(path.join(tmpdir(), 'honeycrisp-versions-'));
after(() => rmSync(root, { recursive: true, force: true, maxRetries: 10 }));

const made = path.join(root, 'docs-site');
const git = (...args) =>
  execFileSync(
    'git',
    ['-c', 'user.name=Nobody', '-c', 'user.email=nobody@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args],
    { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] },
  );
const write = (file, text) => {
  mkdirSync(path.dirname(path.join(root, 'docs', file)), { recursive: true });
  writeFileSync(path.join(root, 'docs', file), text);
};
const release = (tag) => {
  git('add', '.');
  git('commit', '-q', '-m', tag);
  git('tag', '-a', tag, '-m', tag);
};
const make = () => execFileSync(process.execPath, ['scripts/versions.mjs'], { cwd: made, stdio: 'pipe' });
const read = (file) => JSON.parse(readFileSync(path.join(made, file), 'utf8'));
const pagesOf = (items) => items.flatMap((item) => (item.type === 'doc' ? [item.id] : pagesOf(item.items)));

for (const file of ['scripts/versions.mjs', 'sidebars.js']) {
  cpSync(path.join(site, file), path.join(made, file));
}
writeFileSync(path.join(root, '.gitignore'), 'docs-site/v*\n');
git('init', '-q');
// A page comes out of a tag as it went in, whatever this computer does with line endings.
git('config', 'core.autocrlf', 'false');

test('a release from before there were docs is not a version', () => {
  writeFileSync(path.join(root, 'main.go'), 'package main\n');
  release('v0.1.0');
  write('README.md', '# Docs\n');
  write('guide/bar.md', '# The bar\n');
  write('guide/old.md', '# Old\n');
  make();
  assert.equal(existsSync(path.join(made, 'versions.json')), false);
});

test('every stable release with docs is a version', () => {
  release('v0.2.0');
  write('guide/bar.md', '# The bar, better\n');
  release('v0.3.0-rc.1');
  write('guide/tray.md', '# The tray\n');
  rmSync(path.join(root, 'docs/guide/old.md'));
  release('v0.3.0');
  write('guide/bar.md', '# The bar, not released\n');
  make();

  assert.deepEqual(read('versions.json'), ['0.3.0', '0.2.0']);
  const info = read('versions-info.json');
  assert.equal(info.newest, '0.3.0');
  assert.match(info.dates['0.2.0'], /^\d{4}-\d\d-\d\d$/);
  assert.deepEqual(info.changes['0.3.0'], {
    'README.md': { release: '0.2.0', how: 'first' },
    'guide/bar.md': { release: '0.3.0', how: 'changed' },
    'guide/tray.md': { release: '0.3.0', how: 'new' },
  });
  assert.deepEqual(info.changes.next['guide/bar.md'], { release: null, how: 'changed' });

  const old = path.join(made, 'versioned_docs/version-0.2.0/guide/bar.md');
  assert.equal(readFileSync(old, 'utf8'), '# The bar\n');
});

test('a version has the menu of today, with the pages it has', () => {
  const menu = (version) => read(`versioned_sidebars/version-${version}-sidebars.json`).mainSidebar;
  assert.deepEqual(pagesOf(menu('0.3.0')), ['guide/bar', 'guide/tray']);
  assert.deepEqual(pagesOf(menu('0.2.0')), ['guide/bar', 'guide/old']);
  assert.equal(menu('0.2.0').at(-1).label, 'Only in this version');
  assert.equal(menu('0.3.0').at(-1).label, 'The bar');
});
