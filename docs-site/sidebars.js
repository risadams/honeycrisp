// @ts-check

// The docs, set as a track list in the order a newcomer plays them: what it is and getting it,
// short jobs to try, then every part of the bar and the panel, and last the pages for looking
// things up. The site numbers the tracks from this order and times each one from its words
// (src/plugins/tracks.js), so neither is written here.
//
// Every page is listed by hand, under a short label, so the order is the one written here and
// never a file name's. src/plugins/sidebar-complete.js fails the build if a page under docs/ is
// missing. docs/README.md isn't a track: the site draws its front page in its place.
//
// Released versions use this menu too, without the pages they don't have: scripts/versions.mjs
// makes theirs from it.

const doc = (id, label) => ({ type: 'doc', id, label });
const group = (label, items) => ({ type: 'category', label, collapsible: false, items });

/** @type {import('@docusaurus/plugin-content-docs').SidebarsConfig} */
const sidebars = {
  mainSidebar: [
    group('Start', [
      doc('what-it-is', 'What it is'),
      doc('getting-it', 'Getting it'),
      doc('signing-in', 'Signing in'),
      doc('tour', 'A tour'),
    ]),
    group('Walkthroughs', [
      doc('walkthroughs/tell-two-playlists-apart', 'Tell two playlists apart'),
      doc('walkthroughs/favorites-on-shuffle', 'Play favorites on shuffle'),
      doc('walkthroughs/keep-a-song', 'Keep a song you just heard'),
      doc('walkthroughs/find-something-new', 'Find something new'),
      doc('walkthroughs/taskbar-back', 'Get your taskbar back'),
    ]),
    group('The bar', [
      doc('guide/bar', 'The bar on the taskbar'),
      doc('guide/tray', 'The tray icon'),
      doc('guide/full-screen', 'Full screen and presentations'),
    ]),
    group('The panel', [
      doc('guide/playlists', 'Playlists'),
      doc('guide/discover', 'Discover'),
      doc('guide/favorites', 'Favorites'),
      doc('guide/shuffle', 'Shuffle and order'),
      doc('guide/lyrics', 'Lyrics'),
      doc('guide/search', 'Search'),
    ]),
    group('Looking things up', [
      doc('reference/mouse-and-keys', 'Mouse and keys'),
      doc('reference/settings', 'Settings'),
      doc('reference/switches', 'Command-line switches'),
      doc('reference/troubleshooting', "When something's wrong"),
      doc('reference/limits', "What it doesn't do"),
      doc('reference/privacy', 'Privacy'),
    ]),
  ],
};

module.exports = sidebars;
