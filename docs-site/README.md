# The docs site

This folder turns the pages in [`../docs`](../docs) into a website. The pages are plain
Markdown that also reads properly on GitHub, so there's one copy of the docs and two places
to read it.

It's built with [Docusaurus](https://docusaurus.io/). It needs Node.js 22 or later.

## Run it

```powershell
npm install
npm start
```

`npm start` shows the site at `http://localhost:3000/honeycrisp/` and reloads as you edit a
page. It has no search, because the search index is made from built pages.

To see the site as it's published, search included:

```powershell
npm run build
npm run serve
```

A build stops on a dead link, on a link to a heading that isn't there, and on a page that's
in no menu.

## Add or move a page

1. Write the page in `../docs`, with a `# Title` and one paragraph under it. That paragraph
   is the page's description on the front page and in search results.
2. List it in [`sidebars.js`](sidebars.js). The order there is the order of the track list,
   and it sets each page's number.
3. If it belongs on the front page's "I want to" list, add it in
   [`src/components/Front.js`](src/components/Front.js).

Reading times are worked out from the words and pictures. Notes are GitHub's alerts
(`> [!NOTE]` and the rest), which the site draws in its own style.

## Pictures

The pictures in `../docs/img` are taken from the real interface showing a made-up library:
every song, artist and playlist in them is invented in
[`scripts/sample.mjs`](scripts/sample.mjs). Nobody's account is used.

```powershell
npm run screenshots
npm run screenshots -- panel lyrics
```

The first takes all of them, in both themes. The second takes only the ones named. It needs
Chrome or Edge (Edge leaves blank windows in Alt+Tab), and the app's pages built once
(`wails3 build` in the repository, or `.\run.ps1`). No window opens and the app isn't started.

A page writes a picture twice, once for each theme:

```markdown
![What it shows](img/panel-light.webp#gh-light-mode-only)
![What it shows](img/panel-dark.webp#gh-dark-mode-only)
```

## Versions

Each stable release tag (`v0.2.0`, not `v0.2.0-rc.1`) whose `docs/` has a `README.md` becomes
a version of the docs. The newest is the site's front door, `main` is "Next" at `/next/`,
and older ones sit at `/0.1.0/` and so on. A page that changed in a release is marked in the
track list and listed under "What's new".

[`scripts/versions.mjs`](scripts/versions.mjs) makes all of this from the tags before every
build. Nothing is committed and a release needs no extra step. Until there's such a tag, the
site shows `main`'s docs alone, with no version menu.

## Publishing

[`.github/workflows/docs.yml`](../.github/workflows/docs.yml) builds the site for every pull
request that touches the docs. It publishes to GitHub Pages, from a `gh-pages` branch, only
when the repository variable `PUBLISH_DOCS` is `true`. To turn publishing on:

1. In the repository's settings, add the variable `PUBLISH_DOCS` with the value `true`.
2. Push to `main`, or run the workflow by hand. It makes the `gh-pages` branch.
3. Under Pages, choose "Deploy from a branch" and pick `gh-pages`.

The address is set in [`docusaurus.config.js`](docusaurus.config.js) as `url` and `baseUrl`.

## Tests

```powershell
npm test
```

They cover the version script, on a made-up repository with tags of its own, and the small
helpers that number pages, time them and label notes and pictures.
