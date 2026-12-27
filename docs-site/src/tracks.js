// What the site works out about each page, so that the menu can be set as a track list: its
// number, how long it takes to read, the sentence under its title, and whether its release
// changed it. src/plugins/tracks.js gathers these for every version; nothing here reads a file.

const minor = (version) => version.split('.').slice(0, 2).join('.');

// The pages of a menu in the order they're listed, each with the group it's in.
function trackList(items, part = null) {
  return items.flatMap((item) => {
    if (item.type === 'category') {
      return trackList(item.items, item.label);
    }
    return item.type === 'doc' ? [{ id: item.id, label: item.label, part }] : [];
  });
}

// Markdown as the words a reader sees: no pictures, link addresses, tags or marks.
function plain(markdown) {
  return markdown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// How long a page takes to read, in whole minutes: 200 words a minute, and a fifth of a
// minute to look at each picture. A picture is written twice, light and dark, and counts once.
function minutes(markdown) {
  const pictures = (markdown.match(/!\[[^\]]*\]\([^)]*\)/g) || []).filter((picture) => !picture.includes('#gh-dark-mode-only'));
  const words = plain(markdown)
    .split(' ')
    .filter((word) => /[\p{L}\p{N}]/u.test(word));
  return Math.max(1, Math.round(words.length / 200 + pictures.length / 5));
}

// The paragraph under a page's title, as plain words: what the page is about.
function lede(markdown) {
  const blocks = markdown.replace(/\r\n/g, '\n').split(/\n{2,}/).map((block) => block.trim());
  const title = blocks.findIndex((block) => /^# /.test(block));
  const next = blocks[title + 1] || '';
  return title < 0 || /^(#|>|[-*|]|\d+\.|```|!\[|<)/.test(next) ? '' : plain(next);
}

// What a version's reader should know about when a page changed. info is versions-info.json,
// which scripts/versions.mjs makes from the release tags; version is a release's name, or
// "next" for main. mark is set when the page changed in this very release (or, for Next, since
// the newest one).
function changeOf(info, version, file) {
  const change = info?.changes?.[version]?.[file];
  if (!change) {
    return {};
  }
  const { how, release } = change;
  if (!release) {
    return {
      mark: 'Next',
      changed: how === 'new' ? 'New here, and in no release yet' : `Changed since ${info.newest}, in no release yet`,
    };
  }
  if (how === 'first') {
    return release === version ? {} : { changed: `The same since ${release}` };
  }
  return {
    ...(minor(release) === minor(version) && { mark: minor(version) }),
    changed: how === 'new' ? `New in ${release}` : `Last changed in ${release}`,
  };
}

module.exports = { changeOf, lede, minor, minutes, plain, trackList };
