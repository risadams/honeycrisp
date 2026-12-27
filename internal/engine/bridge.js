// Honeycrisp bridge. This script is injected into the Apple Music web player, which runs in a
// window the app keeps out of sight. It talks to the page's own MusicKit player and reports to
// the Go side with window.chrome.webview.postMessage. Every message is "hc:" followed by JSON.
//
// Go calls in through window.__honeycrisp:
//   cmd(name, arg)        fire and forget: play, pause, toggle, next, prev, seek, volume, shuffle, ...
//   call(id, name, args)  does some work and answers with {t: "res", id, ok, data | error}
(() => {
  'use strict';
  // Only ever run in the Apple Music page itself, never in a page it may have wandered to.
  if (location.protocol !== 'https:' || location.hostname !== 'music.apple.com') return;
  // Injected a second time into the same document: say hello again and leave it at that.
  if (window.__honeycrisp) {
    window.__honeycrisp.hello();
    return;
  }
  // The app broadcasts events to all of its windows. Give them somewhere quiet to land here.
  if (!window._wails) window._wails = { dispatchWailsEvent() {} };

  const PREFIX = 'hc:';
  const send = (msg) => {
    try {
      window.chrome.webview.postMessage(PREFIX + JSON.stringify(msg));
    } catch (_) {
      // Not inside the app's webview, or the message could not be serialised. Nothing to do.
    }
  };

  const clip = (v, max = 300) => (typeof v === 'string' ? v.slice(0, max) : '');
  const num = (v, fallback = 0) => (typeof v === 'number' && isFinite(v) ? v : fallback);

  /** @type {any} */
  let mk = null;

  // ---------- reading the player ----------

  const artworkURL = (artwork, size = 240) => {
    const url = artwork && typeof artwork.url === 'string' ? artwork.url : '';
    if (!url.startsWith('https://')) return '';
    return url.replace('{w}', String(size)).replace('{h}', String(size)).replace('{f}', 'jpg').replace('{c}', '');
  };

  const track = (item) => {
    if (!item) return null;
    const a = item.attributes || {};
    const play = a.playParams || {};
    return {
      id: clip(String(item.id ?? ''), 80),
      catalogId: clip(String(play.catalogId ?? (play.isLibrary ? '' : play.id ?? item.id ?? '')), 80),
      title: clip(a.name ?? item.title),
      artist: clip(a.artistName ?? item.artistName),
      album: clip(a.albumName ?? item.albumName),
      artwork: artworkURL(a.artwork ?? item.artwork),
      durationMs: Math.round(num(a.durationInMillis ?? item.playbackDuration)),
    };
  };

  // Shuffle is a mode of the player: 0 is off and 1 shuffles songs.
  const shuffleModes = () => (window.MusicKit && window.MusicKit.PlayerShuffleMode) || { off: 0, songs: 1 };
  const shuffleOn = () => mk.shuffleMode === shuffleModes().songs || mk.shuffleMode === 'songs';
  const setShuffle = (on) => {
    const modes = shuffleModes();
    mk.shuffleMode = on ? modes.songs : modes.off;
  };

  // What the queue was filled from, so the interface can say "playing from". Only this script
  // fills the queue, so it is the one that knows.
  let source = { kind: '', id: '', name: '' };

  // Which songs are favorites, as far as has been asked. The key is "s:" and a catalogue id,
  // or "l:" and a library id for a song that is in no catalogue.
  const favs = new Map();
  const favKey = (t) => (t && t.catalogId ? 's:' + t.catalogId : t && t.id ? 'l:' + t.id : '');

  const playbackName = () => {
    const states = (window.MusicKit && window.MusicKit.PlaybackStates) || {};
    const name = states[mk.playbackState];
    return typeof name === 'string' ? name : 'none';
  };

  const snapshot = () => {
    const item = mk.nowPlayingItem || null;
    const queue = mk.queue || {};
    const fav = favs.get(favKey(track(item)));
    return {
      t: 'state',
      authorized: !!mk.isAuthorized,
      storefront: clip(mk.storefrontCountryCode || mk.storefrontId || '', 8),
      playback: playbackName(),
      playing: !!mk.isPlaying,
      time: num(mk.currentPlaybackTime),
      duration: num(mk.currentPlaybackDuration) || (item ? num(item.playbackDuration) / 1000 : 0),
      volume: Math.min(1, Math.max(0, num(mk.volume, 1))),
      item: track(item),
      queuePosition: num(queue.position, -1),
      queueLength: num(queue.length, 0),
      shuffle: shuffleOn(),
      favorite: fav === true,
      favoriteKnown: fav !== undefined,
      source: source.name,
      sourceId: source.id,
      sourceKind: source.kind,
    };
  };

  // State goes out at once for real changes, and at most once a second for the playback clock.
  let lastSent = 0;
  let timer = 0;
  const report = (urgent) => {
    if (!mk) return;
    const wait = urgent ? 0 : Math.max(0, 1000 - (Date.now() - lastSent));
    if (timer) {
      if (!urgent) return;
      clearTimeout(timer);
    }
    timer = setTimeout(() => {
      timer = 0;
      lastSent = Date.now();
      try {
        send(snapshot());
      } catch (err) {
        send({ t: 'error', where: 'snapshot', message: clip(String(err && err.message || err)) });
      }
    }, wait);
  };

  // ---------- Apple Music API helpers ----------

  const api = async (path, params) => {
    const res = await mk.api.music(path, params);
    return (res && res.data) || {};
  };

  // Follows "next" links until there are no more, or the cap is reached.
  const pages = async (path, params, cap) => {
    const out = [];
    let next = path;
    let first = true;
    while (next && out.length < cap) {
      const body = await api(next, first ? params : undefined);
      first = false;
      for (const row of body.data || []) out.push(row);
      next = typeof body.next === 'string' ? body.next : '';
    }
    return out.slice(0, cap);
  };

  const storefront = () => mk.storefrontId || mk.storefrontCountryCode || 'us';

  // A request that changes something. MusicKit sends it with the listener's own tokens. The
  // player Apple's page ships reads the method from the top of the options, and the one in
  // Apple's documentation from fetchOptions, so it is given both ways. A request that fails
  // does not always throw, so the status is checked as well.
  const write = async (method, path, params) => {
    const res = await mk.api.music(path, params, { method, fetchOptions: { method } });
    const status = res && typeof res.status === 'number' ? res.status : 0;
    if (status && (status < 200 || status > 299)) throw new Error('status ' + status);
    if (res && Array.isArray(res.errors) && res.errors.length) throw new Error('refused');
    // A write that worked comes back with nothing. Data here means it went out as a read.
    if (res && res.data && Array.isArray(res.data.data)) throw new Error('not sent as a write');
  };

  // Asks which of these songs are favorites, a hundred at a time, and remembers the answers.
  // Apple marks a favorite as a personal rating of 1.
  const loadFavs = async (tracks) => {
    const songs = [];
    const library = [];
    for (const t of tracks) {
      const key = favKey(t);
      if (!key || favs.has(key)) continue;
      if (t.catalogId) songs.push(String(t.catalogId));
      else library.push(String(t.id));
    }
    const ask = async (path, type, ids, prefix) => {
      for (let i = 0; i < ids.length; i += 100) {
        const part = ids.slice(i, i + 100);
        const body = (await api(path, {
          [`ids[${type}]`]: part.join(','),
          [`fields[${type}]`]: 'inLibrary,personalRating',
          'omit[resource]': 'autos',
          relate: 'library',
        })) || {};
        const rows = new Map((body.data || []).map((row) => [String(row.id), (row.attributes || {}).personalRating === 1]));
        // A song Apple says nothing about has no rating, so it is not a favorite.
        for (const id of part) favs.set(prefix + id, rows.get(id) === true);
      }
    };
    if (favs.size > 5000) favs.clear();
    if (songs.length) await ask(`/v1/catalog/${storefront()}`, 'songs', songs, 's:');
    if (library.length) await ask('/v1/me/library', 'library-songs', library, 'l:');
  };

  // Finds out whether the song that is playing is a favorite, once per song.
  const checkNow = () => {
    const now = track(mk.nowPlayingItem);
    if (!now || !mk.isAuthorized || favs.has(favKey(now))) return;
    loadFavs([now]).then(() => report(true), () => {});
  };

  // The kinds of thing that can be queued whole, and the name MusicKit has for each.
  const QUEUE_KEYS = {
    songs: 'song',
    albums: 'album',
    'library-albums': 'album',
    playlists: 'playlist',
    'library-playlists': 'playlist',
    stations: 'station',
  };

  const tracksPath = (kind, id) => {
    const safe = encodeURIComponent(String(id));
    switch (kind) {
      case 'library-playlists': return `/v1/me/library/playlists/${safe}/tracks`;
      case 'library-albums': return `/v1/me/library/albums/${safe}/tracks`;
      case 'playlists': return `/v1/catalog/${storefront()}/playlists/${safe}/tracks`;
      case 'albums': return `/v1/catalog/${storefront()}/albums/${safe}/tracks`;
    }
    throw new Error('unknown kind');
  };

  // An album, playlist or station as the interface lists it. Null for anything else.
  const tile = (row) => {
    const kind = String((row && row.type) || '');
    if (!row || kind === 'songs' || !QUEUE_KEYS[kind]) return null;
    const a = row.attributes || {};
    const name = clip(a.name);
    if (!name) return null;
    return {
      kind,
      id: clip(String(row.id), 80),
      name,
      sub: clip(a.artistName || a.curatorName || ''),
      artwork: artworkURL(a.artwork, 240),
    };
  };
  // The same album can be on a shelf twice, once from the library and once from the catalogue
  // or simply played twice: each thing is listed once.
  const tiles = (rows) => {
    const seen = new Set();
    const out = [];
    for (const row of rows || []) {
      const item = tile(row);
      if (!item || seen.has(item.kind + ':' + item.id) || out.length === 12) continue;
      seen.add(item.kind + ':' + item.id);
      out.push(item);
    }
    return out;
  };

  const seconds = (stamp) => {
    if (!stamp) return -1;
    const parts = String(stamp).replace(/s$/, '').split(':').map(Number);
    if (parts.some((p) => !isFinite(p))) return -1;
    return parts.reduce((total, p) => total * 60 + p, 0);
  };

  // Apple sends lyrics as TTML. Each <p> is a line, with a begin time when the lyrics are synced.
  const parseLyrics = (ttml) => {
    const doc = new DOMParser().parseFromString(ttml, 'text/xml');
    const lines = [];
    for (const p of Array.from(doc.getElementsByTagName('p')).slice(0, 600)) {
      const text = clip((p.textContent || '').replace(/\s+/g, ' ').trim(), 400);
      if (text) lines.push({ at: seconds(p.getAttribute('begin')), text });
    }
    return { synced: lines.length > 0 && lines.every((l) => l.at >= 0), lines };
  };

  const lyricsCache = new Map();

  const startPlaying = async () => {
    try {
      await mk.play();
    } catch (err) {
      send({ t: 'error', where: 'play', message: clip(String(err && err.message || err)) });
      throw err;
    }
  };

  const requests = {
    async playlists() {
      // "tags" is how Apple marks the playlist of favorite songs. Ask without it if the
      // library will not answer with it.
      let rows;
      try {
        rows = await pages('/v1/me/library/playlists', { limit: 100, 'extend[library-playlists]': 'tags' }, 400);
      } catch (_) {
        rows = await pages('/v1/me/library/playlists', { limit: 100 }, 400);
      }
      const seen = new Set();
      const out = [];
      let named = null;
      for (const p of rows) {
        const id = clip(String(p.id), 80);
        if (seen.has(id)) continue;
        seen.add(id);
        const a = p.attributes || {};
        const row = {
          id,
          name: clip(a.name),
          artwork: artworkURL(a.artwork, 240),
          added: clip(String(a.dateAdded || ''), 30),
          // A playlist saved from Apple Music is in the catalogue and cannot be edited.
          mine: !(a.hasCatalog === true && a.canEdit === false),
          favorites: Array.isArray(a.tags) && a.tags.includes('favorited'),
        };
        // Apple keeps the list of favorites itself, so the listener cannot edit it.
        if (!named && a.canEdit === false && /^favou?rite songs$/i.test(row.name)) named = row;
        out.push(row);
      }
      // Without tags, the best that can be done is to know the list by its English name.
      if (named && !out.some((p) => p.favorites)) named.favorites = true;
      return out;
    },

    async tracks({ kind, id }) {
      const rows = await pages(tracksPath(kind, id), { limit: 100 }, 1000);
      return rows.map(track);
    },

    // How many songs something holds, or -1 when Apple does not say.
    async count({ kind, id }) {
      const body = await api(tracksPath(kind, id), { limit: 1 });
      return num((body.meta || {}).total, -1);
    },

    // Plays an album, a playlist or a station. index is the song to start from, or -1. shuffle
    // is true or false to set the order, and anything else to leave it as it is.
    async playItem({ kind, id, index, shuffle, name }) {
      const key = QUEUE_KEYS[kind];
      if (!key) throw new Error('unknown kind');
      const from = num(index, -1);
      const wanted = typeof shuffle === 'boolean' ? shuffle : shuffleOn();
      const options = { [key]: String(id), startPlaying: true };
      if (from >= 0) {
        // The chosen song comes first: queue in order from it, then shuffle what follows.
        options.startWith = from;
        setShuffle(false);
      } else {
        setShuffle(wanted);
      }
      await mk.setQueue(options);
      if (from >= 0 && wanted) setShuffle(true);
      source = { kind: String(kind), id: clip(String(id), 80), name: clip(String(name || ''), 120) };
      if (!mk.isPlaying) await startPlaying();
      return true;
    },

    // What Apple suggests: the listener's station, their recommendations, what they play most
    // and played last, and the charts. Each part is asked for on its own, so one that fails
    // only leaves its shelf out.
    async discover() {
      const sf = storefront();
      const quiet = (job) => job.catch(() => ({}));
      const mine = !!mk.isAuthorized;
      const none = Promise.resolve({});
      const [station, picks, heavy, recent, charts] = await Promise.all([
        mine ? quiet(api(`/v1/catalog/${sf}/stations`, { 'filter[identity]': 'personal' })) : none,
        mine ? quiet(api('/v1/me/recommendations', { limit: 6 })) : none,
        mine ? quiet(api('/v1/me/history/heavy-rotation', { limit: 10 })) : none,
        mine ? quiet(api('/v1/me/recent/played', { limit: 10 })) : none,
        quiet(api(`/v1/catalog/${sf}/charts`, { types: 'albums,playlists', limit: 12 })),
      ]);
      const shelves = [];
      const shelf = (key, title, items) => {
        if (items.length) shelves.push({ key, title: clip(String(title || ''), 120), items });
      };
      for (const group of (picks.data || []).slice(0, 4)) {
        const a = group.attributes || {};
        const contents = ((group.relationships || {}).contents || {}).data;
        shelf('picks', (a.title || {}).stringForDisplay || '', tiles(contents));
      }
      shelf('heavy', '', tiles(heavy.data));
      shelf('recent', '', tiles(recent.data));
      const chart = (type) => ((((charts.results || {})[type] || [])[0] || {}).data);
      shelf('topAlbums', '', tiles(chart('albums')));
      shelf('topPlaylists', '', tiles(chart('playlists')));
      return { station: tile((station.data || [])[0]), shelves };
    },

    // Which of these songs are favorites. The answer is keyed by each song's id.
    async favorites({ tracks }) {
      const list = (Array.isArray(tracks) ? tracks : []).slice(0, 1000).map((t) => ({
        id: clip(String((t && t.id) || ''), 80),
        catalogId: clip(String((t && t.catalogId) || ''), 80),
      }));
      await loadFavs(list);
      const out = {};
      for (const t of list) {
        const known = favs.get(favKey(t));
        if (t.id && known !== undefined) out[t.id] = known;
      }
      return out;
    },

    // Adds a song to the listener's favorites or takes it out, the way Apple's own player
    // does: the same address, POST to add and DELETE to remove.
    async setFavorite({ id, catalogId, on }) {
      const t = { id: clip(String(id || ''), 80), catalogId: clip(String(catalogId || ''), 80) };
      const key = favKey(t);
      if (!key) throw new Error('no song');
      const type = t.catalogId ? 'songs' : 'library-songs';
      await write(on ? 'POST' : 'DELETE', '/v1/me/favorites', { [`ids[${type}]`]: t.catalogId || t.id });
      favs.set(key, !!on);
      report(true);
      return !!on;
    },

    async search({ term }) {
      const q = clip(String(term || '').trim(), 100);
      if (!q) return { songs: [], albums: [], artists: [] };
      const body = await api(`/v1/catalog/${storefront()}/search`, { term: q, types: 'songs,albums,artists', limit: 6 });
      const r = body.results || {};
      const rows = (group) => ((r[group] || {}).data || []);
      return {
        songs: rows('songs').map(track),
        albums: rows('albums').map((a) => ({
          id: clip(String(a.id), 80),
          title: clip((a.attributes || {}).name),
          artist: clip((a.attributes || {}).artistName),
          artwork: artworkURL((a.attributes || {}).artwork, 96),
        })),
        artists: rows('artists').map((a) => ({
          id: clip(String(a.id), 80),
          name: clip((a.attributes || {}).name),
          artwork: artworkURL((a.attributes || {}).artwork, 96),
        })),
      };
    },

    async playSong({ id }) {
      await mk.setQueue({ song: String(id), startPlaying: true });
      source = { kind: 'songs', id: clip(String(id), 80), name: '' };
      if (!mk.isPlaying) await startPlaying();
      return true;
    },

    async playAlbum({ id }) {
      await mk.setQueue({ album: String(id), startPlaying: true });
      source = { kind: 'albums', id: clip(String(id), 80), name: '' };
      if (!mk.isPlaying) await startPlaying();
      return true;
    },

    async playArtist({ id }) {
      const artist = encodeURIComponent(String(id));
      const body = await api(`/v1/catalog/${storefront()}/artists/${artist}/view/top-songs`, { limit: 20 });
      const ids = (body.data || []).map((s) => String(s.id));
      if (!ids.length) throw new Error('no songs for this artist');
      await mk.setQueue({ songs: ids, startPlaying: true });
      source = { kind: 'artists', id: clip(String(id), 80), name: '' };
      if (!mk.isPlaying) await startPlaying();
      return true;
    },

    async lyrics() {
      const now = track(mk.nowPlayingItem);
      if (!now || !now.catalogId) return { songId: now ? now.id : '', synced: false, lines: [] };
      if (!lyricsCache.has(now.catalogId)) {
        const body = await api(`/v1/catalog/${storefront()}/songs/${encodeURIComponent(now.catalogId)}/lyrics`);
        const ttml = (((body.data || [])[0] || {}).attributes || {}).ttml || '';
        if (lyricsCache.size > 50) lyricsCache.clear();
        lyricsCache.set(now.catalogId, parseLyrics(ttml));
      }
      return { songId: now.id, ...lyricsCache.get(now.catalogId) };
    },

    // What the page looks like, for diagnostics and for the app's own start-up check.
    async probe() {
      return {
        href: clip(location.href, 200),
        musicKit: clip(String((window.MusicKit && window.MusicKit.version) || ''), 40),
        hasApi: !!(mk.api && mk.api.music),
        authorized: !!mk.isAuthorized,
        storefront: clip(storefront(), 8),
        visibility: document.visibilityState,
        shuffle: shuffleOn(),
      };
    },
  };

  // ---------- signing in ----------

  // The page's own Sign In button opens Apple's sign-in sheet inside the page: the flow Apple
  // runs for its web player. MusicKit's authorize() is the one for other people's sites. Its
  // pop-up takes a good sign-in here and then answers "Authorization failed".
  const SIGN_IN_BUTTON = 'button[data-testid="sign-in-button"], button.commerce-button.signin';
  const signIn = async () => {
    if (mk.isAuthorized) return;
    // The sidebar that holds the button may still be drawing.
    for (let tries = 0; tries < 24; tries++) {
      const button = document.querySelector(SIGN_IN_BUTTON);
      if (button) {
        button.click();
        return;
      }
      await new Promise((done) => setTimeout(done, 250));
    }
    // The window is on screen by now, so the listener can still find the button themselves.
    throw new Error('SIGN_IN_BUTTON_NOT_FOUND');
  };

  const commands = {
    play: () => startPlaying(),
    pause: () => mk.pause(),
    toggle: () => (mk.isPlaying ? mk.pause() : startPlaying()),
    next: () => mk.skipToNextItem(),
    prev: () => mk.skipToPreviousItem(),
    seek: (at) => mk.seekToTime(Math.max(0, num(at))),
    volume: (v) => {
      mk.volume = Math.min(1, Math.max(0, num(v, 1)));
    },
    shuffle: (on) => setShuffle(!!on),
    signIn: () => signIn(),
    signOut: () => mk.unauthorize(),
    report: () => report(true),
  };

  window.__honeycrisp = {
    hello() {
      if (mk) {
        send({ t: 'ready', href: clip(location.href, 200) });
        report(true);
      } else {
        send({ t: 'boot', href: clip(location.href, 200) });
      }
    },
    cmd(name, arg) {
      if (!mk || !Object.prototype.hasOwnProperty.call(commands, name)) return;
      Promise.resolve()
        .then(() => commands[name](arg))
        .catch((err) => send({ t: 'error', where: clip(String(name), 40), message: clip(String(err && err.message || err)) }))
        .finally(() => report(true));
    },
    call(id, name, args) {
      if (!mk) {
        send({ t: 'res', id, ok: false, error: 'the player is not ready yet' });
        return;
      }
      if (!Object.prototype.hasOwnProperty.call(requests, name)) {
        send({ t: 'res', id, ok: false, error: 'unknown request' });
        return;
      }
      Promise.resolve()
        .then(() => requests[name](args || {}))
        .then((data) => send({ t: 'res', id, ok: true, data }))
        .catch((err) => send({ t: 'res', id, ok: false, error: clip(String(err && err.message || err)) }));
    },
  };

  // ---------- start-up: wait for the page to configure MusicKit ----------

  const listen = () => {
    const E = (window.MusicKit && window.MusicKit.Events) || {};
    const urgent = [
      'playbackStateDidChange', 'nowPlayingItemDidChange', 'playbackDurationDidChange', 'playbackVolumeDidChange',
      'authorizationStatusDidChange', 'queueItemsDidChange', 'queuePositionDidChange', 'storefrontCountryCodeDidChange',
      'shuffleModeDidChange',
    ];
    for (const name of urgent) mk.addEventListener(E[name] || name, () => report(true));
    mk.addEventListener(E.nowPlayingItemDidChange || 'nowPlayingItemDidChange', checkNow);
    mk.addEventListener(E.playbackTimeDidChange || 'playbackTimeDidChange', () => report(false));
    mk.addEventListener(E.mediaPlaybackError || 'mediaPlaybackError', (err) => {
      send({ t: 'error', where: 'playback', message: clip(String((err && (err.message || err.name)) || 'playback error')) });
      report(true);
    });
  };

  // Signing in is the page's business, and it does not promise to tell anyone: it may hand
  // MusicKit a token, or set up a new player altogether. So look once a second.
  let wasAuthorized = false;
  const watch = () => {
    try {
      const now = window.MusicKit.getInstance();
      if (now && now !== mk) {
        mk = now;
        listen();
        report(true);
      }
    } catch (_) {
      // Between players. Keep the one we have.
    }
    const authorized = !!mk.isAuthorized;
    if (authorized !== wasAuthorized) {
      wasAuthorized = authorized;
      // Another account has other favorites.
      favs.clear();
      checkNow();
      report(true);
    }
  };

  const attach = () => {
    listen();
    wasAuthorized = !!mk.isAuthorized;
    checkNow();
    setInterval(watch, 1000);
    // A slow heartbeat catches anything else that changed without an event.
    setInterval(() => report(false), 10000);
    send({ t: 'ready', href: clip(location.href, 200) });
    report(true);
  };

  const find = () => {
    try {
      const kit = window.MusicKit;
      const instance = kit && typeof kit.getInstance === 'function' ? kit.getInstance() : null;
      if (instance) {
        mk = instance;
        attach();
        return true;
      }
    } catch (_) {
      // MusicKit throws until it is configured. Keep waiting.
    }
    return false;
  };

  send({ t: 'boot', href: clip(location.href, 200) });
  if (!find()) {
    const poll = setInterval(() => {
      if (find()) clearInterval(poll);
    }, 300);
    document.addEventListener('musickitconfigured', () => {
      if (!mk && find()) clearInterval(poll);
    });
  }
})();
