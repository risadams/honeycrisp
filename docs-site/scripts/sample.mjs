// A stand-in for the Go side of Honeycrisp, for taking the docs' pictures. It serves the built
// pages (frontend/dist) and answers what they ask for with a library that doesn't exist: every
// song, artist, album, playlist and line of lyrics here is made up, so no picture in the docs
// ever shows anyone's own account.
//
// What a page is shown depends on its own address: ?theme=dark, ?bar=light, ?signedout=1,
// ?fav=1, ?shuffle=1 and ?at=46 (seconds into the song).
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

const art = (n) => (n ? `/art/${n}.svg` : '');
const song = ([title, artist, album, seconds, cover], i) => ({
  id: `i.T${i}`,
  catalogId: String(1000 + i),
  title,
  artist,
  album,
  artwork: art(cover),
  durationMs: seconds * 1000,
});

const songs = [
  ['Blue Hour, Kitchen Light', 'Odette Vane', 'Small Rooms', 222, 15],
  ['Tangerine Weather', 'Mako Reyes', 'Tangerine Weather', 178, 2],
  ['A Field Guide to Leaving', 'The Lantern Club', 'Field Guides', 251, 17],
  ['Paper Boats on the Canal at Night, Slowly', 'Ines Calder and the Long Way Home Orchestra', 'Low Tide', 305, 4],
  ['Honey in the Radiator', 'Pilot Season', 'Warm Machines', 199, 5],
  ['Seventeen Umbrellas', 'Odette Vane', 'Small Rooms', 234, 15],
  ['Good Luck, Cartographer', 'North Pier', 'Maps for Nobody', 187, 19],
  ['Slow Mornings', 'Juniper Hale', 'Porch Light', 263, 8],
  ['The Orchard After Rain', 'Mako Reyes', 'Tangerine Weather', 210, 2],
  ['Static and Starlings', 'The Lantern Club', 'Field Guides', 229, 17],
  ['Last Train, Window Seat', 'North Pier', 'Maps for Nobody', 196, 19],
  ['Everything Is Cinnamon', 'Juniper Hale', 'Porch Light', 242, 8],
].map(song);
const playing = songs[7];

const smallRooms = [
  ['Blue Hour, Kitchen Light', 222],
  ['Seventeen Umbrellas', 234],
  ['A Door Left on the Latch', 201],
  ['Small Rooms', 268],
  ['Wallpaper Garden', 187],
  ['The Spare Key', 215],
  ['Lamplight Inventory', 244],
  ['Goodnight, Stairwell', 193],
].map(([title, seconds], i) => ({ ...song([title, 'Odette Vane', 'Small Rooms', seconds, 15], 100 + i) }));

// The songs with a heart. "Slow Mornings" joins them when the page asks for ?fav=1.
const hearted = ['i.T0', 'i.T3', 'i.T9', 'i.T10'];

const playlists = [
  ['p.fav', 'Favorite Songs', '2023-11-02T10:00:00Z', false, true, 0],
  ['p.1', 'Slow mornings', '2024-03-09T18:20:00Z', true, false, 1],
  ['p.2', 'Focus', '2022-01-15T09:00:00Z', true, false, 2],
  ['p.3', 'Focus', '2025-06-21T09:00:00Z', false, false, 3],
  ['p.4', 'Road trip', '2021-07-04T12:00:00Z', true, false, 0],
  ['p.5', 'Chill Mix', '2026-11-30T08:00:00Z', false, false, 13],
  ['p.6', 'Dinner with the neighbours, a long one', '2025-12-24T19:00:00Z', true, false, 6],
  ['p.7', 'Rain', '2020-02-11T08:00:00Z', true, false, 7],
  ['p.8', 'Running 2026', '2026-01-03T07:00:00Z', true, false, 9],
  ['p.9', 'Études', '2019-09-01T07:00:00Z', true, false, 10],
].map(([id, name, added, mine, favorites, cover]) => ({ id, name, artwork: art(cover), added, mine, favorites }));
const counts = { 'p.1': 12, 'p.2': 48, 'p.3': 100, 'p.4': 31, 'p.5': 25, 'p.6': 64, 'p.7': 12, 'p.8': 212, 'p.9': 9 };

const item = (kind, id, name, sub, cover) => ({ kind, id, name, sub, artwork: art(cover) });
const discover = {
  station: item('stations', 'ra.u-1', 'Your Station', '', 0),
  shelves: [
    {
      key: 'picks',
      title: 'Made for You',
      items: [
        item('playlists', 'pl.pm-1', 'Favorites Mix', 'Apple Music', 11),
        item('playlists', 'pl.pm-2', 'New Music Mix', 'Apple Music', 12),
        item('playlists', 'pl.pm-3', 'Chill Mix', 'Apple Music', 13),
        item('playlists', 'pl.pm-4', 'Get Up! Mix', 'Apple Music', 14),
      ],
    },
    {
      key: 'heavy',
      title: '',
      items: [
        item('albums', '2001', 'Small Rooms', 'Odette Vane', 15),
        item('library-playlists', 'p.1', 'Slow mornings', '', 1),
        item('albums', '2002', 'Field Guides', 'The Lantern Club', 17),
        item('stations', 'ra.99', 'Juniper Hale & Similar Artists', '', 8),
      ],
    },
    {
      key: 'recent',
      title: '',
      items: [
        item('albums', '2003', 'Maps for Nobody', 'North Pier', 19),
        item('albums', '2004', 'Porch Light', 'Juniper Hale', 8),
        item('playlists', 'pl.5', 'Rainy Day Jazz', 'Apple Music Jazz', 21),
      ],
    },
    {
      key: 'topAlbums',
      title: '',
      items: [
        item('albums', '2005', 'Warm Machines', 'Pilot Season', 5),
        item('albums', '2006', 'Low Tide', 'Ines Calder', 4),
        item('albums', '2007', 'Tangerine Weather', 'Mako Reyes', 2),
        item('albums', '2002', 'Field Guides', 'The Lantern Club', 17),
      ],
    },
    {
      key: 'topPlaylists',
      title: '',
      items: [
        item('playlists', 'pl.t-1', 'Today’s Quiet Hits', 'Apple Music', 22),
        item('playlists', 'pl.t-2', 'Late Shift', 'Apple Music', 23),
        item('playlists', 'pl.t-3', 'Songs for Ferries', 'Apple Music', 24),
      ],
    },
  ],
};

const lyrics = [
  [12, 'Kettle on before the light comes in'],
  [19, 'The street still folded like a letter'],
  [27, 'I count the stairs, I lose the count again'],
  [35, 'And nothing asks me to be better'],
  [44, 'Slow mornings, slow mornings'],
  [51, 'Let the day come find me here'],
  [60, 'Slow mornings, slow mornings'],
  [67, 'With the window and the year'],
  [78, 'Your coat is where you left it on the chair'],
  [86, 'A postcard from the coast against the mirror'],
  [94, 'I read it twice, I leave it there'],
  [103, 'The radio brings the quiet nearer'],
].map(([at, text]) => ({ at, text }));

const settings = {
  home: 'bar',
  theme: 'light',
  accent: 'rose',
  barSize: 'm',
  barView: 'full',
  buttons: { previous: true, play: true, next: true, copyLink: false, favorite: true },
  language: 'en',
  startup: false,
  barOffset: 0,
};

function answer(name, args, asked, version) {
  const fav = asked.get('fav') === '1';
  const hearts = fav ? [...hearted, playing.id] : hearted;
  switch (name) {
    case 'Player.State': {
      const base = { stage: 'ready', storefront: 'us', volume: 0.6, at: Date.now() };
      if (asked.get('signedout')) {
        return { ...base, authorized: false, playback: 'none', playing: false, time: 0, duration: 0, item: null, queuePosition: -1, queueLength: 0, shuffle: false, favorite: false, favoriteKnown: false, source: '', sourceId: '', sourceKind: '' };
      }
      return { ...base, authorized: true, playback: 'playing', playing: true, time: Number(asked.get('at')) || 84, duration: 263, item: playing, queuePosition: 3, queueLength: 12, shuffle: asked.get('shuffle') === '1', favorite: fav, favoriteKnown: true, source: 'Slow mornings', sourceId: 'p.1', sourceKind: 'library-playlists' };
    }
    case 'Prefs.Get': {
      const dark = asked.get('theme') === 'dark';
      return { settings: { ...settings, theme: dark ? 'dark' : 'light' }, dark, barDark: asked.get('bar') !== 'light', startupOn: false, version };
    }
    case 'Player.Playlists':
      return playlists;
    case 'Player.Count':
      return args[1] === 'p.fav' ? hearts.length : (counts[args[1]] ?? -1);
    case 'Player.Tracks':
      if (args[0] === 'albums') return smallRooms;
      return args[1] === 'p.fav' ? songs.filter(({ id }) => hearts.includes(id)) : songs;
    case 'Player.Favorites':
      return Object.fromEntries(args[0].map(({ id }) => [id, hearts.includes(id)]));
    case 'Player.SetFavorite':
      return args[2];
    case 'Player.ToggleFavorite':
      return true;
    case 'Player.Discover':
      return discover;
    case 'Player.Search':
      return {
        songs: [songs[0], songs[5], song(['Odette, Again', 'North Pier', 'Maps for Nobody', 204, 19], 50)],
        artists: [{ id: '1', name: 'Odette Vane' }],
        albums: [{ id: '2001', title: 'Small Rooms', artist: 'Odette Vane', artwork: art(15) }],
      };
    case 'Player.Lyrics':
      return { songId: playing.id, synced: true, lines: lyrics };
    default:
      return null;
  }
}

// A cover for a record that doesn't exist: two blobs of ink.
const inks = ['#cb0162', '#1a5b6e', '#c48a1e', '#6b3a6e', '#8a5a3c', '#3d8a9f'];
function coverArt(n) {
  const [a, b] = [inks[n % inks.length], inks[(n + 2) % inks.length]];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${a}"/><circle cx="${30 + ((n * 7) % 40)}" cy="${35 + ((n * 11) % 30)}" r="${26 + (n % 3) * 6}" fill="${b}"/></svg>`;
}

// A strip of Windows taskbar with the bar on it, as wide as the bar's page says it needs to be,
// then the tray icons and the clock. Only the bar is Honeycrisp's own page; the rest is drawn
// here to show where it sits.
function taskbar(asked) {
  const dark = asked.get('bar') !== 'light';
  const [ground, text, chip] = dark ? ['#1c1c1c', '#f3f3f3', '#2e2e2e'] : ['#eef1f5', '#1b1b1b', '#dfe3e8'];
  const icon = `/tray/tray-${asked.get('signedout') ? 'signedout' : 'playing'}-${dark ? 'dark' : 'light'}.svg`;
  const glyph = (d) => `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="${text}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><style>
html,body{margin:0;background:${ground};color-scheme:${dark ? 'dark' : 'light'}}
#strip{display:flex;align-items:center;width:720px;height:48px;font:12px/1.35 "Segoe UI",system-ui,sans-serif;color:${text}}
.apps{display:flex;gap:10px;padding-left:16px}.apps i{width:26px;height:26px;border-radius:6px;background:${chip}}
.grow{flex:1}
iframe{display:block;flex:none;width:320px;height:48px;border:0}
.tray{display:flex;align-items:center;gap:12px;padding:0 14px 0 10px}.tray img{width:16px;height:16px}
.clock{padding-right:16px;text-align:right;white-space:nowrap}
</style></head><body><div id="strip">
<div class="apps"><i></i><i></i><i></i></div><div class="grow"></div>
<iframe id="bar" title="The bar" src="/bar.html?${asked.toString().replace(/"/g, '')}"></iframe>
<div class="tray">${glyph('M4 10l4-4 4 4')}<img src="${icon}" alt="">${glyph('M2 6.5a9 9 0 0 1 12 0M4.5 9a5.500 5.500 0 0 1 7 0M8 12h.01')}${glyph('M3 6.500h2.500L9 3.500v9L5.500 9.500H3zM11.500 6a3 3 0 0 1 0 4')}</div>
<div class="clock">10:24 AM<br>6/14/2026</div>
</div><script>
var frame = document.getElementById('bar');
function fit() {
  try {
    var width = Math.ceil(frame.contentDocument.getElementById('bar').getBoundingClientRect().width);
    if (width > 0) frame.style.width = width + 'px';
  } catch (e) {}
}
frame.addEventListener('load', function () { fit(); setInterval(fit, 100); });
</script></body></html>`;
}

const types = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

// Starts the stand-in for the repository at root, on a port of the system's choosing, and
// gives back its address and the way to stop it.
export async function serve(root) {
  const dist = path.join(root, 'frontend', 'dist');
  const bindings = path.join(root, 'frontend', 'bindings', 'github.com', 'risadams', 'honeycrisp');
  const tray = path.join(root, 'branding', 'svg');
  if (!existsSync(path.join(dist, 'index.html')) || !existsSync(path.join(bindings, 'player.ts'))) {
    throw new Error('The pages aren’t built. Run `wails3 build` (or .\\run.ps1) in the repository first: it makes frontend/dist and frontend/bindings.');
  }
  const { version } = JSON.parse(readFileSync(path.join(root, 'frontend', 'package.json'), 'utf8'));

  // The pages call Go by number. The generated bindings say which number is which.
  const names = new Map();
  for (const file of ['player.ts', 'prefs.ts', 'shell.ts']) {
    const service = file[0].toUpperCase() + file.slice(1, -3);
    for (const part of readFileSync(path.join(bindings, file), 'utf8').split('export function ').slice(1)) {
      const name = /^(\w+)\(/.exec(part);
      const id = /\$Call\.ByID\((\d+)/.exec(part);
      if (name && id) {
        names.set(Number(id[1]), `${service}.${name[1]}`);
      }
    }
  }

  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://x');
    const send = (type, body, status = 200) => {
      response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      response.end(body);
    };
    if (url.pathname === '/wails/runtime') {
      let body = '';
      request.on('data', (chunk) => (body += chunk));
      request.on('end', () => {
        let out = null;
        try {
          const message = JSON.parse(body || '{}');
          const asked = new URL(request.headers.referer || 'http://x/').searchParams;
          if (message.object === 0 && message.args?.methodID !== undefined) {
            out = answer(names.get(message.args.methodID) || '', message.args.args || [], asked, version);
          }
        } catch {
          // Not a call this stand-in knows: the page gets nothing back.
        }
        send('application/json', JSON.stringify(out));
      });
      return;
    }
    if (url.pathname === '/taskbar') {
      return send(types['.html'], taskbar(url.searchParams));
    }
    if (url.pathname.startsWith('/art/')) {
      return send(types['.svg'], coverArt(parseInt(url.pathname.slice(5), 10) || 0));
    }
    const from = url.pathname.startsWith('/tray/') ? [tray, url.pathname.slice(5)] : [dist, url.pathname === '/' ? '/index.html' : url.pathname];
    const file = path.join(from[0], path.normalize(from[1]));
    if (!file.startsWith(from[0] + path.sep) || !existsSync(file)) {
      return send('text/plain', 'Not found', 404);
    }
    return send(types[path.extname(file)] || 'application/octet-stream', readFileSync(file));
  });
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise((done) => server.close(done)),
  };
}
