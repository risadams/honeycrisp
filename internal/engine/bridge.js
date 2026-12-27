// Honeycrisp bridge. This script is injected into the Apple Music web player, which runs in a
// window the app keeps out of sight. It talks to the page's own MusicKit player and reports to
// the Go side with window.chrome.webview.postMessage. Every message is "hc:" followed by JSON.
//
// Go calls in through window.__honeycrisp:
//   cmd(name, arg)        fire and forget: play, pause, toggle, next, prev, seek, volume, ...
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

  const playbackName = () => {
    const states = (window.MusicKit && window.MusicKit.PlaybackStates) || {};
    const name = states[mk.playbackState];
    return typeof name === 'string' ? name : 'none';
  };

  const snapshot = () => {
    const item = mk.nowPlayingItem || null;
    const queue = mk.queue || {};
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
      const rows = await pages('/v1/me/library/playlists', { limit: 100 }, 400);
      return rows.map((p) => ({
        id: clip(String(p.id), 80),
        name: clip((p.attributes || {}).name),
        artwork: artworkURL((p.attributes || {}).artwork, 96),
      }));
    },

    async tracks({ playlistId }) {
      const id = encodeURIComponent(String(playlistId));
      const rows = await pages(`/v1/me/library/playlists/${id}/tracks`, { limit: 100 }, 1000);
      return rows.map(track);
    },

    async playPlaylist({ playlistId, index }) {
      await mk.setQueue({ playlist: String(playlistId), startWith: Math.max(0, num(index)), startPlaying: true });
      if (!mk.isPlaying) await startPlaying();
      return true;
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
      if (!mk.isPlaying) await startPlaying();
      return true;
    },

    async playAlbum({ id }) {
      await mk.setQueue({ album: String(id), startPlaying: true });
      if (!mk.isPlaying) await startPlaying();
      return true;
    },

    async playArtist({ id }) {
      const artist = encodeURIComponent(String(id));
      const body = await api(`/v1/catalog/${storefront()}/artists/${artist}/view/top-songs`, { limit: 20 });
      const ids = (body.data || []).map((s) => String(s.id));
      if (!ids.length) throw new Error('no songs for this artist');
      await mk.setQueue({ songs: ids, startPlaying: true });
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
    ];
    for (const name of urgent) mk.addEventListener(E[name] || name, () => report(true));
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
      report(true);
    }
  };

  const attach = () => {
    listen();
    wasAuthorized = !!mk.isAuthorized;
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
