// What the three pages (panel, bar, settings) share: keeping up with the player and the
// settings, the theme, and a few small builders for the parts they have in common.

import { Events } from "@wailsio/runtime";
import { Player, Prefs } from "../bindings/github.com/risadams/honeycrisp";
import type { PrefsView } from "../bindings/github.com/risadams/honeycrisp";
import type { State, Track } from "../bindings/github.com/risadams/honeycrisp/internal/engine";
import { localize, setLanguage } from "./i18n";

export type { PrefsView, State, Track };

export interface Page {
  /** Which page this is. The bar takes its theme from the taskbar, the others from Settings. */
  name: "panel" | "bar" | "settings";
  /** Called with every report from the player, and once at the start. */
  onState(state: State): void;
  /** Called when the settings change, and once at the start, after the theme and language are applied. */
  onPrefs(prefs: PrefsView): void;
}

const idle: State = {
  stage: "starting",
  authorized: false,
  storefront: "",
  playback: "none",
  playing: false,
  time: 0,
  duration: 0,
  volume: 1,
  item: null,
  queuePosition: -1,
  queueLength: 0,
  shuffle: false,
  favorite: false,
  favoriteKnown: false,
  source: "",
  sourceId: "",
  sourceKind: "",
  at: 0,
};

/** Wires a page up: loads the settings and the player's state, then follows both. */
export async function start(page: Page): Promise<void> {
  document.body.dataset.page = page.name;
  // Leave a trace of anything that goes wrong where the self-test can read it.
  const trouble = (what: unknown) => (document.body.dataset.error = String(what).slice(0, 200));
  window.addEventListener("error", (e) => trouble(e.message));
  window.addEventListener("unhandledrejection", (e) => trouble(e.reason));
  addFilters();

  const applyPrefs = (prefs: PrefsView) => {
    const dark = page.name === "bar" ? prefs.barDark : prefs.dark;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.dataset.accent = prefs.settings.accent;
    setLanguage(prefs.settings.language);
    localize();
    page.onPrefs(prefs);
  };

  // An event carries one value; be ready for it to arrive wrapped in a list.
  const first = <T>(data: unknown): T => (Array.isArray(data) ? data[0] : data) as T;
  let last = idle;
  Events.On("settings", (ev) => {
    applyPrefs(first<PrefsView>(ev.data));
    // The words changed, so everything that was drawn from the state needs drawing again.
    page.onState(last);
  });
  Events.On("player", (ev) => {
    last = first<State>(ev.data);
    page.onState(last);
  });

  const [prefs, state] = await Promise.all([Prefs.Get(), Player.State()]);
  applyPrefs(prefs);
  last = state.stage ? state : idle;
  page.onState(last);
}

/** Where the song is right now, in seconds: the last report, run on by the clock if playing. */
export function position(state: State): number {
  let at = state.time;
  if (state.playing && state.at > 0) at += Math.max(0, (Date.now() - state.at) / 1000);
  return state.duration > 0 ? Math.min(at, state.duration) : at;
}

/** Seconds as m:ss. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(isFinite(seconds) ? seconds : 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// ---------- small builders ----------

type Attrs = Record<string, string | number | boolean | undefined>;

/**
 * Builds an element. Text from Apple Music (titles, names, lyrics) only ever goes in as a
 * string child, which becomes a text node: it is never parsed as HTML.
 */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...children: (Node | string | null | undefined)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === undefined || value === false) continue;
    el.setAttribute(name, value === true ? "" : String(value));
  }
  for (const child of children) if (child != null) el.append(child);
  return el;
}

const paths: Record<string, string> = {
  previous: "M18 6.5v11L9.5 12z M6 6.5v11",
  next: "M6 6.5v11l8.5-5.5z M18 6.5v11",
  play: "M8.5 5.5v13l10-6.5z",
  pause: "M9 6v12 M15 6v12",
  volume: "M4 10v4h3l5 4V6l-5 4z M16 9a4 4 0 0 1 0 6",
  link: "M10.5 13.5a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7l-1 1 M13.5 10.5a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7l1-1",
  check: "M5 12.5l4.5 4.5L19 7.5",
  heart: "M12 20.3s-7.3-4.5-7.3-10.2a4.1 4.1 0 0 1 7.3-2.6 4.1 4.1 0 0 1 7.3 2.6c0 5.7-7.3 10.2-7.3 10.2z",
  shuffle:
    "M3 7h3.5c2 0 3.2 1 4.3 2.6l2.4 4.8c1.1 1.6 2.3 2.6 4.3 2.6H21 M3 17h3.5c1.3 0 2.3-.4 3.1-1.2 M14.4 8.2c.8-.8 1.8-1.2 3.1-1.2H21 M18.5 4.5 21 7l-2.5 2.5 M18.5 14.5 21 17l-2.5 2.5",
};

/** One of the app's line icons, drawn in the current text colour. */
export function icon(name: keyof typeof paths | string, size = 22, stroke = 1.75): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", String(stroke));
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  svg.dataset.icon = name;
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", paths[name] ?? "");
  svg.append(path);
  return svg;
}

/** Swaps the icon inside a button, leaving the button itself (and the focus on it) alone. */
export function setIcon(holder: Element, name: string, size = 22, stroke = 1.75): void {
  const now = holder.querySelector("svg");
  if (now?.dataset.icon === name) return;
  const next = icon(name, size, stroke);
  if (now) now.replaceWith(next);
  else holder.append(next);
}

/**
 * Makes a button the heart of a song: outlined when the song is not a favorite, filled when it
 * is. The label says what a press would do, so the state never rests on colour alone.
 */
export function setHeart(button: Element, on: boolean, label: string, size = 22): void {
  button.setAttribute("aria-pressed", String(on));
  button.setAttribute("aria-label", label);
  setIcon(button, "heart", size);
}

// Three inks for a cover's stand-in washes, chosen by the song so the same song always gets
// the same three.
const washes = [
  ["var(--ink-rose)", "var(--ink-teal)", "var(--ink-ochre)"],
  ["var(--ink-teal-soft)", "var(--ink-plum)", "var(--ink-rose)"],
  ["var(--ink-ochre)", "var(--ink-rose)", "var(--ink-teal)"],
  ["var(--ink-plum)", "var(--ink-ochre)", "var(--ink-teal-soft)"],
  ["var(--ink-sepia)", "var(--ink-teal)", "var(--ink-rose)"],
];

function pick(seed: string): string[] {
  let n = 0;
  for (let i = 0; i < seed.length; i++) n = (n * 31 + seed.charCodeAt(i)) >>> 0;
  return washes[n % washes.length];
}

/** A cover: the artwork when there is some, over washes of ink that show until it loads. */
export function cover(extra = ""): HTMLElement {
  const img = h("img", { alt: "", loading: "lazy", decoding: "async" });
  const el = h("span", { class: `cover ${extra}`.trim(), "aria-hidden": "true" }, h("i"), h("i"), h("i"), img);
  img.addEventListener("load", () => el.classList.add("has-art"));
  img.addEventListener("error", () => el.classList.remove("has-art"));
  return el;
}

/** Points a cover at a song, album or artist. An empty url leaves the washes showing. */
export function setCover(el: HTMLElement, url: string, seed: string): void {
  const [c1, c2, c3] = pick(seed || "honeycrisp");
  el.style.setProperty("--c1", c1);
  el.style.setProperty("--c2", c2);
  el.style.setProperty("--c3", c3);
  const img = el.querySelector("img")!;
  if (img.dataset.url === url) return;
  img.dataset.url = url;
  el.classList.remove("has-art");
  if (url) img.src = url;
  else img.removeAttribute("src");
}

/** The two SVG filters that give washes of ink their uneven edge. */
function addFilters(): void {
  if (document.getElementById("wc-edge")) return;
  const ns = "http://www.w3.org/2000/svg";
  const make = (tag: string, attrs: Record<string, string>, ...children: Element[]) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    el.append(...children);
    return el;
  };
  const svg = make(
    "svg",
    { class: "filters", "aria-hidden": "true", focusable: "false" },
    make(
      "defs",
      {},
      make(
        "filter",
        { id: "wc-edge", x: "-20%", y: "-20%", width: "140%", height: "140%" },
        make("feTurbulence", { type: "fractalNoise", baseFrequency: "0.012", numOctaves: "3", seed: "4", result: "noise" }),
        make("feDisplacementMap", { in: "SourceGraphic", in2: "noise", scale: "14" }),
        make("feGaussianBlur", { stdDeviation: "0.6" }),
      ),
    ),
  );
  document.body.append(svg);
}
