// The panel: what is playing, with playlists, suggestions, lyrics and search underneath.

import { Player, Shell } from "../bindings/github.com/risadams/honeycrisp";
import type { Discover, Item, Lyrics, Playlist, SearchResults, Shelf } from "../bindings/github.com/risadams/honeycrisp/internal/engine";
import { clock, cover, h, icon, position, setCover, setHeart, setIcon, start, type State, type Track } from "./app";
import { t, type Key } from "./i18n";

const TABS = ["playlists", "discover", "lyrics", "search"] as const;
type Tab = (typeof TABS)[number];
/** The two tabs that list things which can be opened. */
type Home = "playlists" | "discover";

/** How to play a list: as the shuffle switch says, from the first song, or shuffled. */
const KEEP = "";
const IN_ORDER = "inOrder";
const SHUFFLE = "shuffle";

/** Lists are asked for again when they are older than this. */
const STALE = 5 * 60_000;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const views = { loading: $("loading"), signin: $("signin"), player: $("player") };
const nowCover = cover("lg");
const seek = $<HTMLInputElement>("seek");
const volume = $<HTMLInputElement>("volume");
const playButton = document.querySelector<HTMLButtonElement>(".controls [data-act=toggle]")!;
const favButton = $<HTMLButtonElement>("fav");
const shuffleButton = $<HTMLButtonElement>("shuffle");
const body = $("body");

let state: State | null = null;
let tab: Tab = "playlists";
const opened = Date.now();

// ---------- what is playing ----------

function render(next: State): void {
  const songChanged = next.item?.id !== state?.item?.id;
  state = next;

  const view = next.stage !== "ready" ? "loading" : next.authorized ? "player" : "signin";
  for (const [name, el] of Object.entries(views)) el.hidden = name !== view;
  document.body.dataset.view = view === "player" ? tab : view;
  if (view !== "player") return;

  const item = next.item;
  const eyebrow = $("now-state");
  eyebrow.hidden = !item;
  eyebrow.textContent = next.playing ? t("nowPlaying") : t("paused");
  $("now-title").textContent = item ? item.title : t("nothingPlaying");
  const artist = $("now-artist");
  artist.textContent = item ? item.artist : t("pickSomething");
  // An artist stays on one line; the hint shown when nothing is playing may wrap.
  artist.classList.toggle("one-line", !!item);
  $("now-album").textContent = item?.album ?? "";
  setCover(nowCover, item?.artwork ?? "", item?.id ?? "");

  playButton.setAttribute("aria-label", next.playing ? t("pause") : t("play"));
  setIcon(playButton.querySelector(".icon")!, next.playing ? "pause" : "play", 24, 2);
  for (const b of document.querySelectorAll<HTMLButtonElement>(".transport .ib")) b.disabled = !item;

  // What Apple says about the song that is playing wins, unless a change is on its way there.
  if (item && next.favoriteKnown && !writing.has(favKey(item)) && favOf.get(favKey(item)) !== next.favorite) {
    favOf.set(favKey(item), next.favorite);
    paintHearts();
  }
  paintNowHeart();
  shuffleButton.setAttribute("aria-pressed", String(next.shuffle));
  paintSource();

  seek.disabled = !item || next.duration <= 0;
  seek.max = String(Math.max(1, Math.round(next.duration)));
  $("dur").textContent = clock(next.duration);

  if (!volumeHeld) {
    const v = Math.round(next.volume * 100);
    volume.value = String(v);
    $("volume-text").textContent = String(v);
  }

  tick();
  markCurrent();
  if (songChanged && tab === "lyrics") loadLyrics();
}

/** Moves everything that follows the clock: the position line, the times, the lyric line. */
function tick(): void {
  if (!state) return;
  if (state.stage !== "ready") {
    // A page that has not answered in twenty seconds is probably offline.
    if (Date.now() - opened > 20_000) $("loading-note").textContent = t("stillStarting");
    return;
  }
  const at = position(state);
  if (!seeking) {
    seek.value = String(Math.round(at));
    $("pos").textContent = clock(at);
  }
  const span = Number(seek.max) || 1;
  seek.style.setProperty("--done", `${Math.min(100, (Number(seek.value) / span) * 100)}%`);
  if (tab === "lyrics") markLine(at);
}

setInterval(() => {
  if (!document.hidden && state?.playing) tick();
  else if (state && state.stage !== "ready") tick();
}, 250);

// Dragging the position line shows where it would land; letting go goes there.
let seeking = false;
seek.addEventListener("input", () => {
  seeking = true;
  $("pos").textContent = clock(Number(seek.value));
  seek.style.setProperty("--done", `${(Number(seek.value) / (Number(seek.max) || 1)) * 100}%`);
});
seek.addEventListener("change", () => {
  Player.Seek(Number(seek.value));
  // Hold the line where it was dropped until the player reports from the new place.
  setTimeout(() => (seeking = false), 600);
});

// The volume slider follows the player except while it is being moved.
let volumeHeld = false;
let volumeSent = 0;
volume.addEventListener("pointerdown", () => (volumeHeld = true));
volume.addEventListener("pointerup", () => setTimeout(() => (volumeHeld = false), 400));
volume.addEventListener("input", () => {
  $("volume-text").textContent = volume.value;
  const now = Date.now();
  if (now - volumeSent < 50) return;
  volumeSent = now;
  Player.SetVolume(Number(volume.value) / 100);
});
volume.addEventListener("change", () => Player.SetVolume(Number(volume.value) / 100));

document.addEventListener("click", (event) => {
  const el = (event.target as Element).closest<HTMLElement>("[data-act], [data-tab]");
  if (!el) return;
  if (el.dataset.tab) return setTab(el.dataset.tab as Tab);
  switch (el.dataset.act) {
    case "previous":
      return void Player.Previous();
    case "toggle":
      return void Player.Toggle();
    case "next":
      return void Player.Next();
    case "favorite":
      if (state?.item) setFavorite(state.item, !isFavorite(state.item));
      return;
    case "shuffle":
      return toggleShuffle();
    case "back":
      return closeCollection();
    case "play-all":
      return playAll(IN_ORDER);
    case "shuffle-all":
      return playAll(SHUFFLE);
    case "settings":
      return void Shell.OpenSettings();
  }
});

$("sign-in").addEventListener("click", () => Player.SignIn());

// ---------- shuffle, and where the music is coming from ----------

function toggleShuffle(): void {
  if (!state) return;
  const on = !state.shuffle;
  // Show it at once; the player's next report confirms it.
  state = { ...state, shuffle: on };
  shuffleButton.setAttribute("aria-pressed", String(on));
  paintSource();
  Player.SetShuffle(on);
}

// A word about something that just went wrong takes the place of the source for a moment.
let aside = "";
let asideTimer = 0;

function sayAside(text: string): void {
  aside = text;
  paintSource();
  clearTimeout(asideTimer);
  asideTimer = window.setTimeout(() => {
    aside = "";
    paintSource();
  }, 3000);
}

/** The line under the position: what the songs are coming from, and in what order. */
function paintSource(): void {
  $("source").textContent = aside || sourceText();
}

function sourceText(): string {
  const s = state;
  if (!s?.item) return "";
  if (s.sourceKind === "stations") return s.source || t("station");
  const order = s.shuffle ? t("shuffled") : t("inOrder");
  if (s.source) return `${s.source} · ${order}`;
  return s.queueLength > 1 ? order : "";
}

// ---------- favorites ----------

// What is known about which songs are favorites. A song with a catalogue id is known by it,
// so the same song is the same favorite in every list; a song without one by its library id.
const favOf = new Map<string, boolean>();
/** The songs with a change on its way to Apple. */
const writing = new Set<string>();

type Ref = Pick<Track, "id" | "catalogId">;
const favKey = (track: Ref) => (track.catalogId ? `s:${track.catalogId}` : `l:${track.id}`);
const isFavorite = (track: Ref) => favOf.get(favKey(track)) === true;

function paintNowHeart(): void {
  const item = state?.item;
  favButton.disabled = !item;
  const on = !!item && isFavorite(item);
  setHeart(favButton, on, on ? t("removeFavorite") : t("addFavorite"));
}

function paintHeart(el: HTMLElement): void {
  const on = favOf.get(el.dataset.key ?? "") === true;
  const title = el.dataset.title ?? "";
  setHeart(el, on, t(on ? "removeFavoriteNamed" : "addFavoriteNamed", { title }), 20);
}

function paintHearts(): void {
  for (const el of document.querySelectorAll<HTMLElement>(".heart[data-key]")) paintHeart(el);
}

/** Asks which of these songs are favorites, for the hearts in a list. */
async function loadHearts(tracks: Track[]): Promise<void> {
  const ask = tracks.filter((track) => track.id && !favOf.has(favKey(track)));
  if (ask.length > 0) {
    let found: { [id: string]: boolean | undefined };
    try {
      found = (await Player.Favorites(ask.map((track) => ({ id: track.id, catalogId: track.catalogId })))) ?? {};
    } catch {
      return;
    }
    for (const track of ask) {
      const known = found[track.id];
      if (known !== undefined && !writing.has(favKey(track))) favOf.set(favKey(track), known);
    }
  }
  paintHearts();
  paintNowHeart();
}

/** Adds a song to the listener's favorites in Apple Music, or takes it out. */
async function setFavorite(track: Ref, on: boolean): Promise<void> {
  const key = favKey(track);
  if (writing.has(key)) return;
  const was = favOf.get(key);
  // Show it at once, and take it back if Apple says no.
  writing.add(key);
  favOf.set(key, on);
  paintHearts();
  paintNowHeart();
  try {
    favOf.set(key, await Player.SetFavorite(track.id, track.catalogId, on));
    favoritesChanged();
  } catch {
    if (was === undefined) favOf.delete(key);
    else favOf.set(key, was);
    sayAside(t("favoriteFailed"));
  }
  writing.delete(key);
  paintHearts();
  paintNowHeart();
}

/** The list of favorites is no longer what was last read, so it is read again when next opened. */
function favoritesChanged(): void {
  const list = playlists?.find((p) => p.favorites);
  if (list) {
    tracksOf.delete(keyOf(LIBRARY_PLAYLIST, list.id));
    countOf.delete(keyOf(LIBRARY_PLAYLIST, list.id));
  } else {
    // Apple makes the list with the first favorite, so look for it next time.
    playlistsAt = 0;
  }
}

// ---------- tabs ----------

function setTab(next: Tab): void {
  tab = next;
  localStorage.setItem("hc.tab", next);
  for (const b of document.querySelectorAll<HTMLElement>("[data-tab]")) b.setAttribute("aria-pressed", String(b.dataset.tab === next));
  if (state?.stage === "ready" && state.authorized) document.body.dataset.view = next;
  showBody();
  body.scrollTop = 0;
  if (next === "playlists") loadPlaylists();
  if (next === "discover") loadDiscover();
  if (next === "lyrics") loadLyrics();
  if (next === "search") $("search").focus();
  if (current()) showDetail();
}

/** Shows the tab's own section, or the playlist or album opened from it. */
function showBody(): void {
  const c = current();
  for (const name of TABS) $(`tab-${name}`).hidden = name !== tab || c !== null;
  $("detail").hidden = c === null;
}

/** A line of quiet text for an empty or failed list, with an optional way to try again. */
function note(text: string, retry?: () => void): HTMLElement {
  const p = h("p", { class: "quiet note" }, text);
  if (retry) {
    const again = h("button", { class: "link" }, t("tryAgain"));
    again.addEventListener("click", retry);
    p.append(h("br"), again);
  }
  return p;
}

const songs = (n: number) => (n === 1 ? t("oneSong") : t("songCount", { n }));

function sameSong(a: Ref, b: Track | null | undefined): boolean {
  return !!b && (a.id === b.id || (a.catalogId !== "" && a.catalogId === b.catalogId));
}

/** One song in a list: the song itself, which plays when pressed, and its heart. */
function songRow(track: Track, play: () => Promise<unknown>): HTMLElement {
  const art = cover();
  setCover(art, track.artwork, track.id);
  const row = h(
    "button",
    { class: "row hit", "data-role": "song", "data-id": track.id, "data-catalog": track.catalogId },
    art,
    h(
      "span",
      { class: "row-text" },
      h("span", { class: "row-title one-line", "data-role": "row-title" }, track.title),
      h("span", { class: "row-sub one-line" }, track.artist),
    ),
    h("span", { class: "meta" }, track.durationMs > 0 ? clock(track.durationMs / 1000) : ""),
  );
  row.addEventListener("click", () => play().catch(() => flash(row)));

  const heart = h("button", { class: "ib heart", "data-key": favKey(track), "data-title": track.title });
  paintHeart(heart);
  heart.addEventListener("click", () => setFavorite(track, !isFavorite(track)));
  return h("div", { class: "song" }, row, heart);
}

/** Says, where the listener is looking, that a song would not play. */
function flash(row: HTMLElement): void {
  const sub = row.querySelector(".row-sub");
  if (!sub) return;
  const was = sub.textContent;
  sub.textContent = t("playFailed");
  setTimeout(() => (sub.textContent = was), 2500);
}

/** Marks the song that is playing, and the playlist or album it is playing from, wherever they show. */
function markCurrent(): void {
  for (const row of document.querySelectorAll<HTMLElement>("[data-role=song]")) {
    const on = sameSong({ id: row.dataset.id ?? "", catalogId: row.dataset.catalog ?? "" }, state?.item);
    if ((row.getAttribute("aria-current") === "true") === on) continue;
    row.setAttribute("aria-current", String(on));
    row.querySelector(".dot")?.remove();
    if (on) row.querySelector(".meta")!.before(h("span", { class: "dot", "aria-hidden": "true" }));
  }
  const playing = state?.item && state.sourceId ? keyOf(state.sourceKind, state.sourceId) : "";
  for (const el of document.querySelectorAll<HTMLElement>("[data-role=tile]")) {
    const on = playing !== "" && keyOf(el.dataset.kind ?? "", el.dataset.id ?? "") === playing;
    if ((el.getAttribute("aria-current") === "true") === on) continue;
    el.setAttribute("aria-current", String(on));
    el.querySelector(".dot")?.remove();
    if (on) el.querySelector(".tile-name")!.prepend(h("span", { class: "dot", "aria-hidden": "true" }));
  }
}

// ---------- things that hold songs ----------

const LIBRARY_PLAYLIST = "library-playlists";
const STATION = "stations";

/** A playlist or an album, from the library or from Apple's suggestions. */
interface Collection {
  kind: string;
  id: string;
  /** Its name, as it is shown and as the player is told. */
  name: () => string;
  /** A line about it, for under its name when it is open. */
  about: () => string;
  artwork: string;
  /** The listener's favorite songs, which wear a heart instead of artwork. */
  favorites: boolean;
}

const keyOf = (kind: string, id: string) => `${kind}:${id}`;

/** What each of the two listing tabs has open, if anything. */
const openIn: Record<Home, Collection | null> = { playlists: null, discover: null };
const scrolled: Record<Home, number> = { playlists: 0, discover: 0 };
const tracksOf = new Map<string, { tracks: Track[]; at: number }>();
const detailCover = cover();

function current(): Collection | null {
  return tab === "playlists" || tab === "discover" ? openIn[tab] : null;
}

function heartMark(): SVGSVGElement {
  const mark = icon("heart", 24);
  mark.classList.add("heart-mark");
  return mark;
}

/** A cover with a name under it, which opens or plays what it stands for. */
function tile(c: Collection, sub: string, press: () => void): HTMLButtonElement {
  const art = cover();
  setCover(art, c.favorites ? "" : c.artwork, c.id);
  if (c.favorites) art.append(heartMark());
  const name = c.name();
  // Names are longer than tiles are wide: the whole name is there on hover.
  const el = h(
    "button",
    { class: "tile hit", "data-role": "tile", "data-kind": c.kind, "data-id": c.id, title: name },
    art,
    h("span", { class: "tile-name" }, h("span", { class: "one-line" }, name)),
    h("span", { class: "tile-sub one-line" }, sub),
  );
  el.addEventListener("click", press);
  return el;
}

function openCollection(c: Collection): void {
  if (tab !== "playlists" && tab !== "discover") return;
  scrolled[tab] = body.scrollTop;
  openIn[tab] = c;
  showBody();
  body.scrollTop = 0;
  showDetail();
  document.querySelector<HTMLElement>("#detail [data-act=back]")?.focus();
}

function closeCollection(): void {
  if (tab !== "playlists" && tab !== "discover") return;
  const was = openIn[tab];
  openIn[tab] = null;
  showBody();
  body.scrollTop = scrolled[tab];
  // Put the focus back on what was opened, so the keyboard carries on from there.
  if (was) {
    for (const el of $(`tab-${tab}`).querySelectorAll<HTMLElement>("[data-role=tile]")) {
      if (el.dataset.id === was.id && el.dataset.kind === was.kind) {
        el.focus({ preventScroll: true });
        break;
      }
    }
  }
  if (tab === "playlists") loadPlaylists();
}

/** Draws the open playlist or album: its name, its two buttons and its songs. */
async function showDetail(again = false): Promise<void> {
  const c = current();
  if (!c) return;
  const key = keyOf(c.kind, c.id);
  const list = $("tracks");
  const meta = $("detail-meta");
  const acts = document.querySelectorAll<HTMLButtonElement>("#detail .detail-acts button");

  $("detail-name").textContent = c.name();
  $("detail-sub").textContent = c.about();
  setCover(detailCover, c.favorites ? "" : c.artwork, c.id);
  detailCover.querySelector(".heart-mark")?.remove();
  if (c.favorites) detailCover.append(heartMark());

  const have = tracksOf.get(key);
  if (!have || again || Date.now() - have.at > STALE) {
    if (!have || list.dataset.key !== key) {
      meta.textContent = "";
      list.replaceChildren();
    }
    list.dataset.key = key;
    try {
      const tracks = (await Player.Tracks(c.kind, c.id)) ?? [];
      tracksOf.set(key, { tracks, at: Date.now() });
      countOf.set(key, tracks.length);
      const inGrid = tileSubs.get(key);
      if (inGrid) inGrid.sub.textContent = shortLine(inGrid.playlist);
    } catch {
      // An older copy of the list is better than none.
      if (!have) {
        if (current() === c) list.replaceChildren(note(t("loadFailed"), () => showDetail(true)));
        return;
      }
    }
    if (current() !== c) return;
  }
  list.dataset.key = key;

  const tracks = tracksOf.get(key)!.tracks;
  const minutes = Math.round(tracks.reduce((sum, track) => sum + track.durationMs, 0) / 60_000);
  meta.textContent = songs(tracks.length) + (minutes > 0 ? ` · ${t("minutes", { n: minutes })}` : "");
  for (const b of acts) b.disabled = tracks.length === 0;
  if (tracks.length === 0) {
    list.replaceChildren(note(t(c.favorites ? "noFavorites" : "nothingHere")));
    return;
  }
  list.replaceChildren(...tracks.map((track, index) => songRow(track, () => Player.PlayItem(c.kind, c.id, index, KEEP, c.name()))));
  markCurrent();
  loadHearts(tracks);
}

/** Plays the open playlist or album from the top, in order or shuffled. */
function playAll(order: string): void {
  const c = current();
  if (!c) return;
  Player.PlayItem(c.kind, c.id, -1, order, c.name()).catch(() => sayAside(t("playFailed")));
}

// ---------- playlists ----------

let playlists: Playlist[] | null = null;
let playlistsAt = 0;
let playlistsBusy = false;
let sort: "az" | "recent" = localStorage.getItem("hc.sort") === "recent" ? "recent" : "az";
const findBox = $<HTMLInputElement>("find");

async function loadPlaylists(again = false): Promise<void> {
  if (playlistsBusy) return;
  if (playlists && !again && Date.now() - playlistsAt < STALE) return;
  const holder = $("tiles");
  playlistsBusy = true;
  try {
    playlists = (await Player.Playlists()) ?? [];
    playlistsAt = Date.now();
  } catch {
    // An older copy of the list is better than none.
    if (!playlists) {
      $("find-bar").hidden = true;
      holder.replaceChildren(note(t("loadFailed"), () => loadPlaylists(true)));
    }
    return;
  } finally {
    playlistsBusy = false;
  }
  showPlaylists();
}

/** Text as the find box compares it: no case, no accents. */
const fold = (text: string) =>
  text
    .trim()
    .toLocaleLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");

/** The month and year something joined the library, in the app's language. */
function when(added: string): string {
  const date = new Date(added);
  if (!added || isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(document.documentElement.lang || "en", { month: "short", year: "numeric" }).format(date);
}

function fromPlaylist(p: Playlist): Collection {
  return {
    kind: LIBRARY_PLAYLIST,
    id: p.id,
    name: () => (p.favorites ? t("favorites") : p.name),
    about() {
      if (p.favorites) return t("favoritesAbout");
      const added = when(p.added);
      if (!added) return p.mine ? "" : "Apple Music";
      return t(p.mine ? "added" : "appleAdded", { when: added });
    },
    artwork: p.artwork,
    favorites: p.favorites,
  };
}

/**
 * The line under a playlist's name in the grid. Two playlists can share a name, so this is
 * what tells them apart: the year it was added or that it is Apple's, and how many songs.
 * The line is short and gets cut, so the part that never changes length comes first.
 */
function shortLine(p: Playlist): string {
  const parts: string[] = [];
  if (!p.favorites) parts.push(p.mine ? p.added.slice(0, 4) : t("apple"));
  const count = countOf.get(keyOf(LIBRARY_PLAYLIST, p.id));
  if (count !== undefined && count >= 0) parts.push(songs(count));
  return parts.filter(Boolean).join(" · ");
}

/** The grid's tiles by playlist, so a count that arrives late can be written in. */
const tileSubs = new Map<string, { playlist: Playlist; sub: HTMLElement }>();

function showPlaylists(): void {
  const holder = $("tiles");
  const all = playlists ?? [];
  $("find-bar").hidden = all.length === 0;
  $("sort-text").textContent = t(sort === "az" ? "sortAZ" : "sortRecent");
  $("sort").setAttribute("aria-label", t(sort === "az" ? "sortAZLabel" : "sortRecentLabel"));
  tileSubs.clear();
  counted.disconnect();
  if (all.length === 0) {
    holder.replaceChildren(note(t("noPlaylists")));
    return;
  }

  const q = fold(findBox.value);
  const favorites = all.find((p) => p.favorites);
  const byAdded = (a: Playlist, b: Playlist) => b.added.localeCompare(a.added);
  const byName = (a: Playlist, b: Playlist) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }) || byAdded(b, a);
  // Sorted by name, playlists that share one sit side by side, the older first.
  const rest = all.filter((p) => p !== favorites && (!q || fold(p.name).includes(q))).sort(sort === "az" ? byName : byAdded);
  const shown = favorites && (!q || fold(t("favorites")).includes(q) || fold(favorites.name).includes(q)) ? [favorites, ...rest] : rest;
  if (shown.length === 0) {
    holder.replaceChildren(note(t("noMatch")));
    return;
  }

  holder.replaceChildren(
    ...shown.map((p) => {
      const c = fromPlaylist(p);
      const el = tile(c, shortLine(p), () => openCollection(c));
      tileSubs.set(keyOf(c.kind, c.id), { playlist: p, sub: el.querySelector<HTMLElement>(".tile-sub")! });
      if (!countOf.has(keyOf(c.kind, c.id))) counted.observe(el);
      return el;
    }),
  );
  markCurrent();
}

// How many songs each playlist holds. Apple only says when asked about one playlist, so the
// question waits until a tile scrolls into view, and only a few are out at a time.
const countOf = new Map<string, number>();
const countQueue: string[] = [];
let countsOut = 0;

const counted = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      counted.unobserve(entry.target);
      const id = (entry.target as HTMLElement).dataset.id ?? "";
      if (id && !countOf.has(keyOf(LIBRARY_PLAYLIST, id)) && !countQueue.includes(id)) countQueue.push(id);
    }
    pumpCounts();
  },
  { root: body, rootMargin: "160px" },
);

function pumpCounts(): void {
  while (countsOut < 3 && countQueue.length > 0) {
    const id = countQueue.shift()!;
    const key = keyOf(LIBRARY_PLAYLIST, id);
    countsOut++;
    Player.Count(LIBRARY_PLAYLIST, id)
      .then(
        (n) => countOf.set(key, n),
        () => countOf.set(key, -1),
      )
      .then(() => {
        countsOut--;
        const shown = tileSubs.get(key);
        if (shown) shown.sub.textContent = shortLine(shown.playlist);
        pumpCounts();
      });
  }
}

let findTimer = 0;
findBox.addEventListener("input", () => {
  clearTimeout(findTimer);
  findTimer = window.setTimeout(showPlaylists, 120);
});

$("sort").addEventListener("click", () => {
  sort = sort === "az" ? "recent" : "az";
  localStorage.setItem("hc.sort", sort);
  showPlaylists();
});

// ---------- discover ----------

let discover: Discover | null = null;
let discoverAt = 0;
let discoverBusy = false;

async function loadDiscover(again = false): Promise<void> {
  if (discoverBusy) return;
  if (discover && !again && Date.now() - discoverAt < STALE) return;
  const holder = $("discover");
  if (!discover) holder.replaceChildren(note(t("looking")));
  discoverBusy = true;
  try {
    discover = await Player.Discover();
    discoverAt = Date.now();
  } catch {
    if (!discover) holder.replaceChildren(note(t("loadFailed"), () => loadDiscover(true)));
    return;
  } finally {
    discoverBusy = false;
  }
  showDiscover();
}

const kindWords: Record<string, Key> = {
  albums: "album",
  "library-albums": "album",
  playlists: "playlist",
  "library-playlists": "playlist",
  stations: "station",
};

function fromItem(item: Item): Collection {
  const kind = () => (kindWords[item.kind] ? t(kindWords[item.kind]) : "");
  return {
    kind: item.kind,
    id: item.id,
    name: () => item.name,
    about: () => [kind(), item.sub].filter(Boolean).join(" · "),
    artwork: item.artwork,
    favorites: false,
  };
}

/** A station cannot be opened to see its songs, so pressing one plays it. */
function playStation(item: Item, name: string): void {
  Player.PlayItem(STATION, item.id, -1, KEEP, name).catch(() => sayAside(t("playFailed")));
}

// The shelves Honeycrisp names itself. Apple names its own recommendations.
const shelfWords: Record<string, Key> = {
  heavy: "heavyRotation",
  recent: "recentlyPlayed",
  topAlbums: "topAlbums",
  topPlaylists: "topPlaylists",
};

function shelf(s: Shelf): HTMLElement[] {
  const title = shelfWords[s.key] ? t(shelfWords[s.key]) : s.title || t("madeForYou");
  const row = h("div", { class: "shelf", role: "group", "aria-label": title });
  for (const item of s.items ?? []) {
    const c = fromItem(item);
    const sub = item.sub || (kindWords[item.kind] ? t(kindWords[item.kind]) : "");
    row.append(tile(c, sub, () => (item.kind === STATION ? playStation(item, item.name) : openCollection(c))));
  }
  return [h("div", { class: "shelf-head" }, h("span", { class: "tag teal" }, title)), row];
}

function showDiscover(): void {
  const found = discover;
  if (!found) return;
  const parts: HTMLElement[] = [];
  const station = found.station;
  if (station) {
    const play = h("button", { class: "btn sm" }, t("playStation"));
    play.addEventListener("click", () => playStation(station, t("yourStation")));
    parts.push(
      h(
        "div",
        { class: "station" },
        h("div", { class: "bloom", "aria-hidden": "true" }),
        h("span", { class: "eyebrow" }, t("madeForYou")),
        h("h2", {}, t("yourStation")),
        h("p", {}, t("stationBody")),
        play,
      ),
    );
  }
  for (const s of found.shelves ?? []) parts.push(...shelf(s));
  if (parts.length === 0) parts.push(note(t("nothingToDiscover"), () => loadDiscover(true)));
  $("discover").replaceChildren(...parts);
  markCurrent();
}

// ---------- lyrics ----------

let lyrics: Lyrics | null = null;
let lyricsFor = "";
let lineNow = -2;
let scrolledAt = 0;

async function loadLyrics(): Promise<void> {
  const id = state?.item?.id ?? "";
  if (id === lyricsFor && lyrics) return;
  lyricsFor = id;
  lyrics = null;
  lineNow = -2;
  const lines = $("lines");
  lines.replaceChildren();
  if (!id) {
    lines.replaceChildren(note(t("noLyrics")));
    return;
  }
  let found: Lyrics;
  try {
    found = await Player.Lyrics();
  } catch {
    found = { songId: id, synced: false, lines: [] };
  }
  if (id !== lyricsFor) return;
  lyrics = found;
  showLyrics();
}

function showLyrics(): void {
  const holder = $("lines");
  const lines = lyrics?.lines ?? [];
  lineNow = -2;
  if (lines.length === 0) {
    holder.replaceChildren(note(t("noLyrics")));
    return;
  }
  holder.replaceChildren(
    ...lines.map((line) => {
      if (line.at < 0) return h("p", { class: "line still" }, h("span", {}, line.text));
      const b = h("button", { class: "line hit" }, h("span", {}, line.text));
      b.addEventListener("click", () => Player.Seek(line.at));
      return b;
    }),
  );
  if (state) markLine(position(state));
}

/** Lights the line being sung and keeps it in view, unless the listener is reading elsewhere. */
function markLine(at: number): void {
  const lines = lyrics?.lines ?? [];
  if (!lyrics?.synced || lines.length === 0) return;
  let now = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].at >= 0 && lines[i].at <= at + 0.25) now = i;
  }
  if (now === lineNow) return;
  lineNow = now;
  const els = $("lines").children;
  for (let i = 0; i < els.length; i++) {
    els[i].classList.toggle("past", i < now);
    if (i === now) els[i].setAttribute("aria-current", "true");
    else els[i].removeAttribute("aria-current");
  }
  if (now >= 0 && Date.now() - scrolledAt > 4000) {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    els[now].scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  }
}

for (const type of ["wheel", "touchmove", "keydown"]) {
  body.addEventListener(type, () => (scrolledAt = Date.now()), { passive: true });
}

// ---------- search ----------

const searchBox = $<HTMLInputElement>("search");
let searchTimer = 0;
let searchRun = 0;
let found: SearchResults | null = null;

searchBox.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = window.setTimeout(search, 300);
});

async function search(): Promise<void> {
  const term = searchBox.value.trim();
  const run = ++searchRun;
  if (!term) {
    found = null;
    $("results").replaceChildren();
    return;
  }
  try {
    const results = await Player.Search(term);
    if (run !== searchRun) return;
    found = results;
    showResults();
  } catch {
    if (run !== searchRun) return;
    found = null;
    $("results").replaceChildren(note(t("searchFailed"), search));
  }
}

function showResults(): void {
  const out = $("results");
  if (!found) {
    out.replaceChildren();
    return;
  }
  const songsFound = found.songs ?? [];
  const artists = found.artists ?? [];
  const albums = found.albums ?? [];
  if (songsFound.length + artists.length + albums.length === 0) {
    out.replaceChildren(note(t("nothingFound")));
    return;
  }
  const group = (label: string, tone: string, rows: HTMLElement[]) =>
    rows.length ? [h("div", { class: "group" }, h("span", { class: `tag ${tone}`.trim() }, label)), ...rows] : [];

  out.replaceChildren(
    ...group(t("songs"), "", songsFound.map((s) => songRow(s, () => Player.PlaySong(s.catalogId || s.id)))),
    ...group(
      t("artists"),
      "teal",
      artists.map((a) => {
        const row = h("button", { class: "row plain hit" }, h("span", { class: "one-line" }, a.name));
        row.addEventListener("click", () => void Player.PlayArtist(a.id).catch(() => {}));
        return row;
      }),
    ),
    ...group(
      t("albums"),
      "plum",
      albums.map((a) => {
        const art = cover();
        setCover(art, a.artwork, a.id);
        const row = h(
          "button",
          { class: "row hit" },
          art,
          h("span", { class: "row-text" }, h("span", { class: "row-title one-line" }, a.title), h("span", { class: "row-sub one-line" }, a.artist)),
        );
        row.addEventListener("click", () => void Player.PlayAlbum(a.id).catch(() => {}));
        return row;
      }),
    ),
  );
  markCurrent();
  loadHearts(songsFound);
}

// ---------- start ----------

$("now-cover").replaceWith(nowCover);
$("detail-cover").replaceWith(detailCover);
$("volume-icon").replaceWith(icon("volume", 20));
setIcon(document.querySelector("[data-act=previous]")!, "previous");
setIcon(document.querySelector("[data-act=next]")!, "next");
setIcon(shuffleButton, "shuffle");

const savedTab = localStorage.getItem("hc.tab") as Tab | null;
if (savedTab && TABS.includes(savedTab)) tab = savedTab;

let listsLoaded = false;

start({
  name: "panel",
  onState(next) {
    render(next);
    // Signed out: forget the library, so the next account does not see this one's.
    if (listsLoaded && next.stage === "ready" && !next.authorized) {
      listsLoaded = false;
      playlists = null;
      playlistsAt = 0;
      discover = null;
      discoverAt = 0;
      openIn.playlists = null;
      openIn.discover = null;
      tracksOf.clear();
      countOf.clear();
      countQueue.length = 0;
      favOf.clear();
      lyrics = null;
      lyricsFor = "";
      $("tiles").replaceChildren();
      $("discover").replaceChildren();
      $("tracks").replaceChildren();
    }
    // The lists need the player, so they wait for the first report that it is ready.
    if (!listsLoaded && next.stage === "ready" && next.authorized) {
      listsLoaded = true;
      setTab(tab);
    }
  },
  onPrefs() {
    // The language may have changed: redraw whatever was written by hand.
    if (!listsLoaded) return;
    if (playlists) showPlaylists();
    showDiscover();
    if (current()) showDetail();
    if (lyrics) showLyrics();
    showResults();
    paintHearts();
  },
});
