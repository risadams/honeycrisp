// The panel: what is playing, with playlists, lyrics and search underneath.

import { Player, Shell } from "../bindings/github.com/risadams/honeycrisp";
import type { Lyrics, Playlist, SearchResults } from "../bindings/github.com/risadams/honeycrisp/internal/engine";
import { clock, cover, h, icon, position, setCover, setIcon, start, type State, type Track } from "./app";
import { t } from "./i18n";

type Tab = "playlists" | "lyrics" | "search";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const views = { loading: $("loading"), signin: $("signin"), player: $("player") };
const nowCover = cover("lg");
const seek = $<HTMLInputElement>("seek");
const volume = $<HTMLInputElement>("volume");
const playButton = document.querySelector<HTMLButtonElement>(".controls [data-act=toggle]")!;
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
  for (const b of document.querySelectorAll<HTMLButtonElement>(".controls .ib")) b.disabled = !item;

  seek.disabled = !item || next.duration <= 0;
  seek.max = String(Math.max(1, Math.round(next.duration)));
  $("dur").textContent = clock(next.duration);

  if (!volumeHeld) {
    const v = Math.round(next.volume * 100);
    volume.value = String(v);
    $("volume-text").textContent = String(v);
  }

  tick();
  markCurrentSong();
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
    case "settings":
      return void Shell.OpenSettings();
  }
});

$("sign-in").addEventListener("click", () => Player.SignIn());

// ---------- tabs ----------

function setTab(next: Tab): void {
  tab = next;
  localStorage.setItem("hc.tab", next);
  for (const b of document.querySelectorAll<HTMLElement>("[data-tab]")) b.setAttribute("aria-pressed", String(b.dataset.tab === next));
  for (const name of ["playlists", "lyrics", "search"]) $(`tab-${name}`).hidden = name !== next;
  if (state?.stage === "ready" && state.authorized) document.body.dataset.view = next;
  body.scrollTop = 0;
  if (next === "playlists") loadPlaylists();
  if (next === "lyrics") loadLyrics();
  if (next === "search") $("search").focus();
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

function sameSong(a: Track, b: Track | null | undefined): boolean {
  return !!b && (a.id === b.id || (a.catalogId !== "" && a.catalogId === b.catalogId));
}

/** One song in a list. */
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
  return row;
}

/** Says, where the listener is looking, that a song would not play. */
function flash(row: HTMLElement): void {
  const sub = row.querySelector(".row-sub");
  if (!sub) return;
  const was = sub.textContent;
  sub.textContent = t("playFailed");
  setTimeout(() => (sub.textContent = was), 2500);
}

/** Marks the row of the song that is playing, in whichever list is showing. */
function markCurrentSong(): void {
  for (const row of document.querySelectorAll<HTMLElement>("[data-role=song]")) {
    const on = sameSong({ id: row.dataset.id ?? "", catalogId: row.dataset.catalog ?? "" } as Track, state?.item);
    if ((row.getAttribute("aria-current") === "true") === on) continue;
    row.setAttribute("aria-current", String(on));
    row.querySelector(".dot")?.remove();
    if (on) row.querySelector(".meta")!.before(h("span", { class: "dot", "aria-hidden": "true" }));
  }
}

// ---------- playlists ----------

let playlists: Playlist[] | null = null;
let playlistId = "";
const tracksOf = new Map<string, Track[]>();
const playlistSelect = $<HTMLSelectElement>("playlist");

async function loadPlaylists(again = false): Promise<void> {
  if (playlists && !again) return;
  const list = $("tracks");
  let loaded: Playlist[];
  try {
    loaded = (await Player.Playlists()) ?? [];
  } catch {
    $("pick").hidden = true;
    list.replaceChildren(note(t("loadFailed"), () => loadPlaylists(true)));
    return;
  }
  playlists = loaded;
  if (loaded.length === 0) {
    $("pick").hidden = true;
    list.replaceChildren(note(t("noPlaylists")));
    return;
  }
  playlistSelect.replaceChildren(...loaded.map((p) => h("option", { value: p.id }, p.name)));
  const saved = localStorage.getItem("hc.playlist") ?? "";
  playlistId = loaded.some((p) => p.id === saved) ? saved : loaded[0].id;
  playlistSelect.value = playlistId;
  $("pick").hidden = false;
  showTracks();
}

async function showTracks(): Promise<void> {
  const id = playlistId;
  const list = $("tracks");
  const meta = $("playlist-meta");
  if (!tracksOf.has(id)) {
    meta.textContent = "";
    list.replaceChildren();
    try {
      tracksOf.set(id, (await Player.Tracks(id)) ?? []);
    } catch {
      if (id === playlistId) list.replaceChildren(note(t("loadFailed"), showTracks));
      return;
    }
    if (id !== playlistId) return;
  }
  const tracks = tracksOf.get(id)!;
  meta.textContent = tracks.length === 1 ? t("oneSong") : t("songCount", { n: tracks.length });
  if (tracks.length === 0) {
    list.replaceChildren(note(t("noSongs")));
    return;
  }
  list.replaceChildren(...tracks.map((track, index) => songRow(track, () => Player.PlayPlaylist(id, index))));
  markCurrentSong();
}

playlistSelect.addEventListener("change", () => {
  playlistId = playlistSelect.value;
  localStorage.setItem("hc.playlist", playlistId);
  showTracks();
});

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
  const songs = found.songs ?? [];
  const artists = found.artists ?? [];
  const albums = found.albums ?? [];
  if (songs.length + artists.length + albums.length === 0) {
    out.replaceChildren(note(t("nothingFound")));
    return;
  }
  const group = (label: string, tone: string, rows: HTMLElement[]) =>
    rows.length ? [h("div", { class: "group" }, h("span", { class: `tag ${tone}`.trim() }, label)), ...rows] : [];

  out.replaceChildren(
    ...group(t("songs"), "", songs.map((s) => songRow(s, () => Player.PlaySong(s.catalogId || s.id)))),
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
  markCurrentSong();
}

// ---------- start ----------

$("now-cover").replaceWith(nowCover);
$("volume-icon").replaceWith(icon("volume", 20));
setIcon(document.querySelector("[data-act=previous]")!, "previous");
setIcon(document.querySelector("[data-act=next]")!, "next");

const savedTab = localStorage.getItem("hc.tab");
if (savedTab === "lyrics" || savedTab === "search") tab = savedTab;

let listsLoaded = false;

start({
  name: "panel",
  onState(next) {
    render(next);
    // Signed out: forget the library, so the next account does not see this one's.
    if (listsLoaded && next.stage === "ready" && !next.authorized) {
      listsLoaded = false;
      playlists = null;
      tracksOf.clear();
      lyrics = null;
      lyricsFor = "";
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
    if (playlists && playlists.length > 0) showTracks();
    if (lyrics) showLyrics();
    showResults();
  },
});
