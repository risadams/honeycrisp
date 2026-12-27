// @ts-check
const { existsSync } = require('node:fs');
const path = require('node:path');
const risInk = require('./src/prism/ris-ink');
const parseFrontMatter = require('./src/front-matter');
const asides = require('./src/remark/asides');
const pictures = require('./src/remark/pictures');
const keys = require('./src/remark/keys');

// The released versions of the docs, newest first: every stable tag, never a release candidate.
// scripts/versions.mjs makes them from the tags before every build. The newest is the default,
// at the site's root, and main's docs are "Next", at /next/. With none (a checkout without
// tags, or `npm start` before `npm run versions`), main's docs are at the root.
function releasedVersions() {
  try {
    return require('./versions.json');
  } catch {
    return [];
  }
}
const versions = releasedVersions();

// The newest release and every release's date, which the footer and the version menu show.
const newest = versions[0] || null;
const releaseDates = versions.length > 0 ? require('./versions-info.json').dates : {};

// Where the site is served: a project's own folder on GitHub Pages, unless SITE_URL and BASE_URL
// say otherwise, as they would for a domain of its own.
const url = process.env.SITE_URL || 'https://risadams.github.io';
const baseUrl = process.env.BASE_URL || '/honeycrisp/';

const source = 'https://github.com/risadams/honeycrisp';
const docs = path.join(__dirname, '..', 'docs');
const editDocs = `${source}/edit/main/docs`;

// A link in the header to one part of the docs: it leads to that part's first page, in the
// version being read, and is lit on every page of the part (src/components/PartLink.js).
const part = (label, folder, docId) => ({ type: 'custom-part', label, folder, docId, position: 'left' });

/** @type {import('@docusaurus/types').Config} */
const config = {
  title: 'Honeycrisp docs',
  tagline: 'Apple Music on the Windows taskbar: how to get it, and every part of it.',
  favicon: 'img/favicon.svg',

  url,
  baseUrl,

  organizationName: 'risadams',
  projectName: 'honeycrisp',
  trailingSlash: false,

  onBrokenLinks: 'throw',
  onBrokenAnchors: 'throw',
  markdown: {
    // Read .md files as CommonMark, not MDX: the docs are written for GitHub, and their
    // prose holds <kbd>, <details> and the like.
    format: 'detect',
    parseFrontMatter,
    hooks: {
      onBrokenMarkdownLinks: 'throw',
    },
  },

  headTags: [
    // What a phone shows for the site saved to its home screen.
    {
      tagName: 'link',
      attributes: { rel: 'apple-touch-icon', href: `${baseUrl}img/apple-touch-icon.png` },
    },
  ],

  customFields: { newest, releaseDates, source, year: new Date().getFullYear() },

  i18n: {
    defaultLocale: 'en',
    locales: ['en'],
  },

  plugins: [
    require.resolve('./src/plugins/sidebar-complete.js'),
    require.resolve('./src/plugins/tracks.js'),
    require.resolve('./src/plugins/front-pages.js'),
    require.resolve('./src/plugins/search-index.js'),
  ],

  presets: [
    [
      'classic',
      /** @type {import('@docusaurus/preset-classic').Options} */
      ({
        docs: {
          path: '../docs',
          // The docs are the whole site, so they start at its root.
          routeBasePath: '/',
          sidebarPath: require.resolve('./sidebars.js'),
          lastVersion: versions[0] || 'current',
          versions: {
            current: {
              label: 'Next',
              path: versions.length > 0 ? 'next' : '',
              banner: versions.length > 0 ? 'unreleased' : 'none',
            },
          },
          // A released version's docs are what its tag holds, so its pages can't be edited.
          // The newest release's lead to the same page on main, where a fix goes.
          editUrl: ({ version, docPath }) =>
            version === 'current' || (version === newest && existsSync(path.join(docs, docPath)))
              ? `${editDocs}/${docPath}`
              : undefined,
          beforeDefaultRemarkPlugins: [asides, keys],
          remarkPlugins: [pictures],
        },
        blog: false,
        theme: {
          customCss: require.resolve('./src/css/custom.css'),
        },
      }),
    ],
  ],

  themeConfig:
    /** @type {import('@docusaurus/preset-classic').ThemeConfig} */
    ({
      image: 'img/social-card.png',
      colorMode: {
        defaultMode: 'light',
        disableSwitch: false,
        respectPrefersColorScheme: true,
      },
      navbar: {
        title: 'Honeycrisp',
        logo: {
          alt: '',
          src: 'img/mark.svg',
        },
        items: [
          part('The guide', 'guide', 'guide/bar'),
          part('Walkthroughs', 'walkthroughs', 'walkthroughs/tell-two-playlists-apart'),
          part('Look it up', 'reference', 'reference/mouse-and-keys'),
          { type: 'custom-news', position: 'left' },
          { type: 'search', position: 'right' },
          { type: 'custom-version', position: 'right' },
          {
            href: source,
            position: 'right',
            className: 'header-github-link',
            'aria-label': 'Honeycrisp on GitHub',
          },
        ],
      },
      prism: {
        theme: risInk.light,
        darkTheme: risInk.dark,
        additionalLanguages: ['bash', 'json', 'powershell'],
      },
    }),
};

module.exports = config;
