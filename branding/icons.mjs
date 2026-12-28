#!/usr/bin/env node
// Builds the Honeycrisp icon set from the vector definitions in this file.
//
//   node branding/icons.mjs
//
// Needs Node 18+ and ImageMagick 7 (`magick`) on PATH. Everything lands next to this file:
//
//   appicon.png          1024 px. Also written to build/appicon.png.
//   icon.ico             16 to 256 px. Also written to build/windows/icon.ico, which is the
//                        icon the build puts in the .exe.
//   png/appicon-N.png    The frames of icon.ico as loose files.
//   tray/STATE-THEME.ico 16, 20, 24 and 32 px. Embedded by branding/embed.go for the tray.
//   tray/STATE-THEME.png The 32 px frame on its own.
//   svg/*.svg            Vector masters.
//
// One more file goes straight to where it is used:
//
//   build/windows/nsis/sidebar.bmp   The picture down the left of the installer's first and
//                                    last pages.
//
// The mark is drawn three ways, because one drawing does not survive every size:
//   full   48 px and up: ink bleed, blush, four round bars.
//   small  16 to 40 px: no bleed, a larger apple, three bars set on that size's pixel grid.
//   tray   16 to 32 px: one flat colour with the bars cut out, so the taskbar shows through.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Shapes, in a 64 unit box.
const BODY = 'M31 20.5 C26 12 11 13.5 8 28 C6 41 15 56 25 57 C28 57.5 29.5 55 32 55.5 C34.5 56 36 58 39 57.5 C48 56 57 43 55 29 C53 15.5 37 12 31 20.5 Z';
const BLUSH = 'M13 23 C16 17.5 23 17 25.5 21 C27 24.5 23 29 18 30 C13.5 30 11.5 27 13 23 Z';
const STEM = 'M31.4 21.5 C31.4 18.5 31.8 16.5 32.6 14.5';
const LEAF = 'M32.6 14.5 C32 8.5 37 4.5 44.5 4 C45 10.5 40 15 32.6 14.5 Z';
// The small drawings get a bigger leaf: it is what makes sixteen pixels read as an apple.
const LEAF_SMALL = 'M32.6 14.5 C31.6 7.5 37.5 3 46 2.6 C46.6 9.5 41 15 32.6 14.5 Z';
const BODY_MID_X = 31.5;

export const INK = { rose: '#cb0162', teal: '#1a5b6e', ochre: '#c48a1e', paper: '#faf6ef' };
// The app icon is one file that sits on light and dark taskbars alike, so its leaf uses a teal
// halfway between the light theme teal (#1a5b6e) and the dark theme teal (#5ba3b8).
export const LEAF_ANY = '#3d8a9f';
export const TRAY = {
  light: { on: '#cb0162', leaf: '#1a5b6e', idle: '#6b625a' },
  dark: { on: '#e24a8a', leaf: '#5ba3b8', idle: '#a89e8f' },
};

// Pixel grids for the small drawings. Bars and dots are [left, top, width, height] in device
// pixels; mid is the column the apple is centred on; round is the bar corner radius.
export const GRID = {
  16: { mid: 8, round: 0, bars: [[4, 9, 2, 3], [7, 7, 2, 6], [10, 8, 2, 4]], dots: [[4, 9, 2, 2], [7, 9, 2, 2], [10, 9, 2, 2]] },
  20: { mid: 10, round: 0, bars: [[6, 11, 2, 3], [9, 9, 2, 7], [12, 10, 2, 5]], dots: [[6, 12, 2, 2], [9, 12, 2, 2], [12, 12, 2, 2]] },
  24: { mid: 12, round: 0, bars: [[7, 13, 2, 5], [11, 10, 2, 10], [15, 11, 2, 7]], dots: [[7, 14, 2, 2], [11, 14, 2, 2], [15, 14, 2, 2]] },
  32: { mid: 15.5, round: 1, bars: [[9, 17, 3, 6], [14, 14, 3, 12], [19, 16, 3, 8]], dots: [[9, 19, 3, 3], [14, 19, 3, 3], [19, 19, 3, 3]] },
  40: { mid: 20, round: 1, bars: [[12, 21, 4, 7], [18, 17, 4, 15], [24, 19, 4, 10]], dots: [[12, 23, 4, 4], [18, 23, 4, 4], [24, 23, 4, 4]] },
};

export const APP_SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256];
export const TRAY_SIZES = [16, 20, 24, 32];
export const TRAY_STATES = ['playing', 'paused', 'signedout'];

const n = (v) => String(Math.round(v * 1000) / 1000);

// Scales then shifts a path made of absolute M, L and C commands.
function place(d, k, tx, ty) {
  let isX = true;
  return d.replace(/-?\d+(?:\.\d+)?/g, (m) => {
    const v = Number(m) * k + (isX ? tx : ty);
    isX = !isX;
    return n(v);
  });
}

// A colour may be a literal or a CSS variable. Variables only work in a style attribute.
const fill = (c) => (c.startsWith('var(') ? `style="fill: ${c}"` : `fill="${c}"`);
const line = (c, w) =>
  `fill="none" stroke-width="${n(w)}" stroke-linecap="round" stroke-linejoin="round" ` +
  (c.startsWith('var(') ? `style="stroke: ${c}"` : `stroke="${c}"`);

/** The full mark, for 48 px and up. Bars sit on a five pixel pitch at 48 px. */
export function full({ rose = INK.rose, bleed = INK.teal, leaf = LEAF_ANY, blush = INK.ochre, bars = INK.paper } = {}) {
  return (
    `<path d="${place(BODY, 1, 4, 3)}" opacity="0.55" ${fill(bleed)}></path>` +
    `<path d="${BODY}" ${fill(rose)}></path>` +
    `<path d="${BLUSH}" opacity="0.8" ${fill(blush)}></path>` +
    `<path d="${STEM}" ${line(leaf, 2.8)}></path>` +
    `<path d="${LEAF}" ${fill(leaf)}></path>` +
    `<circle cx="6" cy="56" r="2.4" ${fill(rose)}></circle>` +
    `<path d="M23.333 35 V45 M30 29 V51 M36.667 32.5 V47.5 M43.333 37 V43" ${line(bars, 4)}></path>`
  );
}

function fit(size, k, ty) {
  const u = 64 / size;
  const tx = GRID[size].mid * u - BODY_MID_X * k;
  return { u, at: (d) => place(d, k, tx, ty) };
}

/** The small app icon, for 16 to 40 px. */
export function small(size, { rose = INK.rose, leaf = LEAF_ANY, blush = INK.ochre, bars = INK.paper, withBlush = size >= 24 } = {}) {
  const g = GRID[size];
  const { u, at } = fit(size, 1.1, -2.2);
  const rects = g.bars
    .map(([x, y, w, h]) => `<rect x="${n(x * u)}" y="${n(y * u)}" width="${n(w * u)}" height="${n(h * u)}" rx="${n(g.round * u)}" ${fill(bars)}></rect>`)
    .join('');
  return (
    `<path d="${at(BODY)}" ${fill(rose)}></path>` +
    (withBlush ? `<path d="${at(BLUSH)}" opacity="0.8" ${fill(blush)}></path>` : '') +
    `<path d="${at(STEM)}" ${line(leaf, 3.6)}></path>` +
    `<path d="${at(LEAF_SMALL)}" ${fill(leaf)}></path>` +
    rects
  );
}

/** The tray icon. Playing has three bars, paused has three dots, signed out is an outline. */
export function tray(size, state, { on = TRAY.light.on, leaf = TRAY.light.leaf, idle = TRAY.light.idle } = {}) {
  const g = GRID[size];
  if (state === 'signedout') {
    const { at } = fit(size, 1.02, 0);
    return (
      `<path d="${at(BODY)}" ${line(idle, 6)}></path>` +
      `<path d="${at(STEM)}" ${line(idle, 3.6)}></path>` +
      `<path d="${at(LEAF_SMALL)}" ${fill(idle)}></path>`
    );
  }
  const { u, at } = fit(size, 1.1, -2.2);
  const holes = (state === 'paused' ? g.dots : g.bars)
    .map(([x, y, w, h]) => `M${n(x * u)} ${n(y * u)} h${n(w * u)} v${n(h * u)} h${n(-w * u)} Z`)
    .join(' ');
  const body = state === 'paused' ? idle : on;
  const top = state === 'paused' ? idle : leaf;
  return (
    `<path fill-rule="evenodd" d="${at(BODY)} ${holes}" ${fill(body)}></path>` +
    `<path d="${at(STEM)}" ${line(top, 3.6)}></path>` +
    `<path d="${at(LEAF_SMALL)}" ${fill(top)}></path>`
  );
}

// NSIS wants the installer's side picture as a 164 by 314 bitmap with no transparency. On a
// display scaled above 100% it stretches the bitmap, so the drawing is kept to flat shapes.
export const SIDEBAR = { width: 164, height: 314, mark: 104, top: 96 };

/** The installer's side picture: the mark on paper. In a 164 by 314 box, not a 64 unit one. */
export function sidebar() {
  const k = SIDEBAR.mark / 64;
  return (
    `<rect width="${SIDEBAR.width}" height="${SIDEBAR.height}" ${fill(INK.paper)}></rect>` +
    `<g transform="translate(${n((SIDEBAR.width - SIDEBAR.mark) / 2)} ${SIDEBAR.top}) scale(${n(k)})">${full()}</g>`
  );
}

/** The right app icon drawing for a pixel size. */
export const appIcon = (size) => (size >= 48 ? full() : small(size));

export const svg = (inner, px = 64) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${px}" height="${px}" viewBox="0 0 64 64">${inner}</svg>\n`;

// Packs frames into one .ico. ImageMagick writes the frames under 256 px as BMP; a 256 px frame
// is added as PNG, which is how Windows icons usually carry it.
function writeIco(magick, frames, file) {
  const small = frames.filter((f) => f.size < 256);
  const large = frames.filter((f) => f.size >= 256);
  magick(...small.map((f) => f.file), file);
  if (!large.length) return;

  const src = fs.readFileSync(file);
  const entries = [];
  for (let i = 0; i < src.readUInt16LE(4); i++) {
    const at = 6 + i * 16;
    const start = src.readUInt32LE(at + 12);
    entries.push({ head: src.subarray(at, at + 8), data: src.subarray(start, start + src.readUInt32LE(at + 8)) });
  }
  for (const f of large) {
    const head = Buffer.alloc(8); // width and height of 0 mean 256
    head.writeUInt16LE(1, 4); // colour planes
    head.writeUInt16LE(32, 6); // bits per pixel
    entries.push({ head, data: fs.readFileSync(f.file) });
  }

  const dir = Buffer.alloc(6 + entries.length * 16);
  dir.writeUInt16LE(1, 2); // type: icon
  dir.writeUInt16LE(entries.length, 4);
  let offset = dir.length;
  entries.forEach((e, i) => {
    const at = 6 + i * 16;
    e.head.copy(dir, at);
    dir.writeUInt32LE(e.data.length, at + 8);
    dir.writeUInt32LE(offset, at + 12);
    offset += e.data.length;
  });
  fs.writeFileSync(file, Buffer.concat([dir, ...entries.map((e) => e.data)]));
}

function build() {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'honeycrisp-icons-'));
  const out = (...p) => path.join(here, ...p);
  for (const d of ['png', 'tray', 'svg']) fs.mkdirSync(out(d), { recursive: true });
  const magick = (...args) => execFileSync('magick', args, { stdio: ['ignore', 'pipe', 'inherit'] });

  // Draws at a whole multiple of the target size, then averages down, so shapes that sit on
  // the pixel grid stay sharp.
  let serial = 0;
  const raster = (inner, size, file) => {
    const over = size * Math.max(1, Math.floor(1024 / size));
    const src = path.join(tmp, `${serial++}.svg`);
    fs.writeFileSync(src, svg(inner, over));
    // No dates or other metadata, so a rebuild with no changes writes the same bytes.
    magick('-background', 'none', src, '-filter', 'Box', '-resize', `${size}x${size}!`, '-strip', '-define', 'png:exclude-chunks=date,time', `PNG32:${file}`);
    return { size, file };
  };

  try {
    raster(full(), 1024, out('appicon.png'));
    const frames = APP_SIZES.map((s) => raster(appIcon(s), s, out('png', `appicon-${s}.png`)));
    writeIco(magick, frames, out('icon.ico'));
    // The Wails build reads its icons from build/.
    if (fs.existsSync(out('..', 'build', 'windows'))) {
      fs.copyFileSync(out('appicon.png'), out('..', 'build', 'appicon.png'));
      fs.copyFileSync(out('icon.ico'), out('..', 'build', 'windows', 'icon.ico'));
    }

    // The installer's side picture, drawn four times over and averaged down like the icons.
    // BMP3 is the plain 24 bit kind NSIS reads.
    const nsis = out('..', 'build', 'windows', 'nsis');
    if (fs.existsSync(nsis)) {
      const { width, height } = SIDEBAR;
      const src = path.join(tmp, 'sidebar.svg');
      fs.writeFileSync(src, `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 4}" height="${height * 4}" viewBox="0 0 ${width} ${height}">${sidebar()}</svg>\n`);
      magick(src, '-filter', 'Box', '-resize', `${width}x${height}!`, '-background', INK.paper, '-alpha', 'remove', '-alpha', 'off', '-strip', `BMP3:${path.join(nsis, 'sidebar.bmp')}`);
    }

    fs.writeFileSync(out('svg', 'appicon.svg'), svg(full()));
    fs.writeFileSync(out('svg', 'appicon-small.svg'), svg(small(32)));

    for (const [theme, colours] of Object.entries(TRAY)) {
      for (const state of TRAY_STATES) {
        const name = `${state}-${theme}`;
        const tframes = TRAY_SIZES.map((s) => raster(tray(s, state, colours), s, path.join(tmp, `${name}-${s}.png`)));
        writeIco(magick, tframes, out('tray', `${name}.ico`));
        fs.copyFileSync(tframes[tframes.length - 1].file, out('tray', `${name}.png`));
        fs.writeFileSync(out('svg', `tray-${name}.svg`), svg(tray(32, state, colours)));
      }
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(`icons written to ${here}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) build();
