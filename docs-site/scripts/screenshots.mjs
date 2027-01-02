// Takes the pictures in docs/img: the real bar, panel and Settings pages, in the light and the
// dark theme, showing a library that doesn't exist (scripts/sample.mjs). Run it after a change
// to how the app looks:
//
//   wails3 build         in the repository, once, and again when the frontend has changed
//   npm run screenshots  in docs-site/, or with names after it, for some of them
//
// It needs Chrome or Edge. No window opens, the app itself isn't started, and nobody signs in:
// the built pages are served to a headless browser, and a stand-in answers what they ask Go for.
// Numbers on a picture are drawn here, at the place of the thing they name, so they stay right
// when the layout moves. The list under the picture in the docs has to match them.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { serve } from './sample.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const out = path.join(root, 'docs', 'img');
const wanted = process.argv.slice(2);
// Pictures are one and a half times the size they're shown at, so they stay sharp on most screens.
const scale = 1.5;

// Draws numbered pins on the page. Each is [selector, which match, how far across and down the
// thing (0 to 1), and a nudge in pixels].
function drawPins({ pins, dark }) {
  pins.forEach(([selector, nth, [across, down], [dx, dy]], i) => {
    const box = document.querySelectorAll(selector)[nth].getBoundingClientRect();
    const pin = document.createElement('span');
    pin.className = 'docs-pin';
    pin.textContent = String(i + 1);
    pin.style.cssText = [
      'position:fixed',
      'z-index:9999',
      `left:${box.left + box.width * across + dx - 13}px`,
      `top:${box.top + box.height * down + dy - 13}px`,
      'display:flex',
      'align-items:center',
      'justify-content:center',
      'width:26px',
      'height:26px',
      'border-radius:50%',
      `background:${dark ? '#5ba3b8' : '#1a5b6e'}`,
      `color:${dark ? '#1a1614' : '#faf6ef'}`,
      `box-shadow:0 0 0 2px ${dark ? '#1a1614' : '#faf6ef'}`,
      "font:500 13px/1 'JetBrains Mono Variable',ui-monospace,monospace",
      'pointer-events:none',
    ].join(';');
    document.body.append(pin);
  });
}

// Chrome comes first, even on Windows, where Edge is always there. Edge tells Windows about its
// tabs, headless or not, and Windows keeps them after Edge has closed: every page opened here
// would stay in Alt+Tab as a blank window called Honeycrisp until Explorer restarts.
async function launch() {
  const chosen = process.env.PICTURES_BROWSER;
  if (chosen || process.platform !== 'win32') {
    return chromium.launch({ channel: chosen || 'chrome' });
  }
  try {
    return await chromium.launch({ channel: 'chrome' });
  } catch (err) {
    console.warn(`Chrome did not start, so this uses Edge, which may leave blank windows in Alt+Tab. (${err.message.split('\n')[0]})`);
    return chromium.launch({ channel: 'msedge' });
  }
}

async function take(browser, site, theme) {
  const dark = theme === 'dark';
  const context = await browser.newContext({ deviceScaleFactor: scale, colorScheme: theme, reducedMotion: 'reduce' });
  const blank = await context.newPage();

  const save = async (page, name, { clip, pins } = {}) => {
    if (wanted.length > 0 && !wanted.includes(name)) {
      return;
    }
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(350);
    if (pins) {
      await page.evaluate(drawPins, { pins, dark });
    }
    const png = (await page.screenshot({ animations: 'disabled', ...(clip && { clip }) })).toString('base64');
    await page.evaluate(() => document.querySelectorAll('.docs-pin').forEach((pin) => pin.remove()));
    // A WebP is a third the size of the PNG, and the browser can make one.
    const webp = await blank.evaluate(async (data) => {
      const picture = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
      const canvas = new OffscreenCanvas(picture.width, picture.height);
      canvas.getContext('2d').drawImage(picture, 0, 0);
      const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: 0.82 })).arrayBuffer());
      return btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
    }, png);
    writeFileSync(path.join(out, `${name}-${theme}.webp`), Buffer.from(webp, 'base64'));
    console.log(name, theme);
  };

  // A page of the app at a size, with what its address asks the stand-in for.
  const open = async (file, width, height, asks = {}) => {
    const page = await context.newPage();
    await page.setViewportSize({ width, height });
    const query = new URLSearchParams({ theme, bar: theme, ...asks });
    await page.goto(`${site}/${file}?${query}`, { waitUntil: 'networkidle' });
    return page;
  };
  const box = (page, selector, nth = 0) => page.locator(selector).nth(nth).boundingBox();
  // From the top of one thing to the bottom of another (or of the window), the panel's width.
  const band = async (page, from, to, pad = 0) => {
    const top = from ? (await box(page, from)).y : 0;
    const end = to ? await box(page, ...[].concat(to)) : null;
    const bottom = end ? end.y + end.height + pad : page.viewportSize().height;
    return { x: 0, y: Math.max(0, top), width: page.viewportSize().width, height: bottom - Math.max(0, top) };
  };

  try {
    // ── The panel: 400 by 720, as it opens above the taskbar. ──
    let page = await open('index.html', 400, 720);
    await page.locator('#tiles .tile-sub').nth(3).filter({ hasText: 'songs' }).waitFor();
    await save(page, 'panel');
    await save(page, 'panel-parts', {
      pins: [
        ['.now', 0, [1, 0.5], [-22, -30]],
        ['#seek', 0, [0.78, 0], [0, -14]],
        ['#fav', 0, [0, 0], [-2, 2]],
        ['.transport', 0, [1, 0.5], [16, 0]],
        ['#shuffle', 0, [1, 0], [2, 2]],
        ['.tabs', 0, [1, 0.5], [-16, 0]],
        ['#volume-text', 0, [1, 0.5], [22, 0]],
        ['.foot [data-act=settings]', 0, [0, 0.5], [-20, 0]],
      ],
    });
    await save(page, 'now-playing', { clip: await band(page, null, '.controls', 12) });
    await save(page, 'playlists', {
      clip: await band(page, '.tabs', ['#tiles .tile', 5], 14),
      pins: [
        ['#find', 0, [1, 0.5], [-22, 0]],
        ['#sort', 0, [0.5, 0], [0, -4]],
        ['#tiles .tile', 0, [0, 0], [18, 18]],
        ['#tiles .tile-sub', 0, [0, 0.5], [76, 0]],
      ],
    });

    await page.locator('#find').fill('fo');
    await page.locator('#tiles .tile').nth(2).waitFor({ state: 'detached' });
    await save(page, 'playlists-find', { clip: await band(page, '.tabs', ['#tiles .tile', 1], 14) });
    await page.locator('#find').fill('');

    await page.locator('#tiles .tile[data-id="p.1"]').click();
    await page.locator('#tracks .row').first().waitFor();
    await save(page, 'playlist-open', {
      clip: await band(page, '.tabs', null),
      pins: [
        ['#detail [data-act=back]', 0, [0, 0], [2, 2]],
        ['#detail [data-act=play-all]', 0, [0, 0], [2, 0]],
        ['#detail [data-act=shuffle-all]', 0, [1, 0], [-2, 0]],
        ['#tracks .heart', 0, [0, 0], [2, 4]],
      ],
    });
    await page.locator('#detail [data-act=back]').click();
    await page.locator('#tiles .tile').first().click();
    await page.locator('#tracks .row').first().waitFor();
    await save(page, 'favorites-open', { clip: await band(page, '.tabs', null) });
    await page.locator('#detail [data-act=back]').click();

    await page.locator('.tab[data-tab=search]').click();
    await page.locator('#search').fill('odette');
    await page.locator('#results .row').first().waitFor();
    await save(page, 'search', { clip: await band(page, '.tabs', null) });

    await page.locator('.tab[data-tab=discover]').click();
    await page.locator('#discover .tile[data-kind=albums]').first().click();
    await page.locator('#tracks .row').first().waitFor();
    await save(page, 'discover-album', { clip: await band(page, '.tabs', null) });
    await page.close();

    page = await open('index.html', 400, 720, { fav: '1', shuffle: '1' });
    await page.locator('#source').filter({ hasText: 'shuffled' }).waitFor();
    await save(page, 'now-playing-shuffled', { clip: await band(page, null, '.controls', 12) });
    await page.close();

    // A minute earlier in the song, so the line being sung is near the top of the list.
    page = await open('index.html', 400, 720, { at: '46' });
    await page.locator('.tab[data-tab=lyrics]').click();
    await page.locator('#lines [aria-current]').waitFor();
    await save(page, 'lyrics');
    await page.close();

    page = await open('index.html', 400, 720, { signedout: '1' });
    await page.locator('#sign-in').waitFor();
    await save(page, 'signin');
    await page.close();

    // Discover is longer than the panel is tall, so its pictures are of the list alone, in a
    // window tall enough to hold all of it.
    page = await open('index.html', 400, 1500);
    await page.locator('.tab[data-tab=discover]').click();
    await page.locator('#discover .shelf').nth(4).waitFor();
    await save(page, 'discover', {
      clip: await band(page, '.tabs', ['#discover .shelf', 2], 4),
      pins: [
        ['#discover .station', 0, [1, 0], [-22, 22]],
        ['#discover .shelf-head', 0, [1, 0.5], [-14, 0]],
        ['#discover .shelf-head', 1, [1, 0.5], [-14, 0]],
        ['#discover .shelf-head', 2, [1, 0.5], [-14, 0]],
      ],
    });
    const charts = await box(page, '#discover .shelf-head', 3);
    const last = await box(page, '#discover .shelf', 4);
    await save(page, 'discover-charts', {
      clip: { x: 0, y: charts.y - 12, width: 400, height: last.y + last.height + 14 - (charts.y - 12) },
    });
    await page.close();

    // ── Settings: 760 by 900. ──
    page = await open('settings.html', 760, 900);
    await page.locator('input[name=home]:checked').waitFor();
    await save(page, 'settings');
    const home = await box(page, '.setting', 0);
    await save(page, 'settings-home', { clip: { x: 0, y: home.y - 14, width: 760, height: home.height + 28 } });
    await page.close();

    // ── The bar, on a strip of taskbar. ──
    const strip = { x: 0, y: 0, width: 720, height: 48 };
    page = await open('taskbar', 720, 48);
    const bar = page.frameLocator('#bar');
    await bar.locator('#title').filter({ hasText: 'Slow Mornings' }).waitFor();
    await page.waitForTimeout(400);
    await save(page, 'taskbar', { clip: strip });
    await bar.locator('#hit').hover();
    await save(page, 'taskbar-hover', { clip: strip });
    await page.close();

    page = await open('taskbar', 720, 48, { signedout: '1' });
    await page.frameLocator('#bar').locator('#title').filter({ hasText: 'Sign in' }).waitFor();
    await page.waitForTimeout(400);
    await save(page, 'taskbar-signin', { clip: strip });
    await page.close();
  } finally {
    await context.close();
  }
}

mkdirSync(out, { recursive: true });
// The three tray icons are drawings already, one for each colour of taskbar.
for (const name of ['playing', 'paused', 'signedout']) {
  for (const theme of ['light', 'dark']) {
    copyFileSync(path.join(root, 'branding', 'svg', `tray-${name}-${theme}.svg`), path.join(out, `tray-${name}-${theme}.svg`));
  }
}

const site = await serve(root);
const browser = await launch();
try {
  await take(browser, site.url, 'light');
  await take(browser, site.url, 'dark');
} finally {
  await browser.close();
  await site.close();
}
