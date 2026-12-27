// The bar: cover and song on the taskbar, with controls that appear under the pointer.

import { Player, Shell } from "../bindings/github.com/risadams/honeycrisp";
import { cover, position, setCover, setHeart, setIcon, start, type State } from "./app";
import { t } from "./i18n";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const bar = $("bar");
const hit = $<HTMLButtonElement>("hit");
const art = cover();
const prog = $<HTMLProgressElement>("prog");
const button = (act: string) => bar.querySelector<HTMLButtonElement>(`.bar-ctl [data-act=${act}]`)!;

let state: State | null = null;

function render(next: State): void {
  state = next;
  const item = next.item;
  const ready = next.stage === "ready";
  const on = ready && next.authorized;
  bar.dataset.state = on ? "on" : "idle";

  let title = t("startingBar");
  let sub = "";
  if (ready && !next.authorized) title = t("signInBar");
  if (on) {
    title = item ? item.title : t("nothingPlaying");
    sub = item?.artist ?? "";
    if (item && !next.playing) {
      const paused = t("paused");
      sub = paused.charAt(0).toUpperCase() + paused.slice(1) + (sub ? ` · ${sub}` : "");
    }
  }
  $("title").textContent = title;
  $("sub").textContent = sub;
  $("sub").hidden = sub === "";
  // The window is narrow and titles are not: the full text is there on hover and for
  // screen readers.
  hit.title = item && on ? `${item.title}\n${item.artist}` : "";
  hit.setAttribute("aria-label", item && on ? t("by", { title: item.title, artist: item.artist }) : title);

  art.classList.toggle("blank", !on || !item);
  setCover(art, on ? (item?.artwork ?? "") : "", item?.id ?? "");

  const toggle = button("toggle");
  toggle.setAttribute("aria-label", next.playing ? t("pause") : t("play"));
  setIcon(toggle, next.playing ? "pause" : "play");
  // The heart shows what Apple last said, except in the moment after it is pressed.
  if (!hearting) setHeart(button("favorite"), next.favorite, next.favorite ? t("removeFavorite") : t("addFavorite"));
  for (const act of ["previous", "toggle", "next", "favorite", "link"]) button(act).disabled = !item;

  tick();
}

function tick(): void {
  if (!state) return;
  prog.max = Math.max(1, state.duration);
  prog.value = Math.min(position(state), prog.max);
}

setInterval(() => {
  if (state?.playing) tick();
}, 500);

// ---------- clicks, the wheel, and dragging along the taskbar ----------

// A press that turns into a drag must not also count as a click when it ends.
let pressedAt: number | null = null;
let dragged = false;

bar.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  pressedAt = event.screenX;
  dragged = false;
});

window.addEventListener("pointermove", (event) => {
  if (pressedAt === null || dragged || Math.abs(event.screenX - pressedAt) < 6) return;
  dragged = true;
  Shell.DragBar();
});

window.addEventListener("pointerup", () => (pressedAt = null));

bar.addEventListener(
  "click",
  (event) => {
    if (dragged) {
      dragged = false;
      event.stopPropagation();
      event.preventDefault();
      return;
    }
    const el = (event.target as Element).closest<HTMLElement>("[data-act]");
    switch (el?.dataset.act) {
      case "panel":
        return void Shell.TogglePanel();
      case "previous":
        return void Player.Previous();
      case "toggle":
        return void Player.Toggle();
      case "next":
        return void Player.Next();
      case "favorite":
        return void toggleFavorite(el);
      case "link":
        return void copyLink(el);
    }
  },
  true,
);

// Pressing the heart fills or empties it at once; Apple's answer then settles it.
let hearting = false;

async function toggleFavorite(el: HTMLElement): Promise<void> {
  if (hearting || !state?.item) return;
  hearting = true;
  const on = !state.favorite;
  setHeart(el, on, on ? t("removeFavorite") : t("addFavorite"));
  try {
    await Player.ToggleFavorite();
  } catch {
    // Apple said no: the heart goes back to what it was.
  }
  hearting = false;
  if (state) render(state);
}

async function copyLink(el: HTMLElement): Promise<void> {
  if (!(await Player.CopyLink())) return;
  setIcon(el, "check");
  el.setAttribute("aria-label", t("linkCopied"));
  setTimeout(() => {
    setIcon(el, "link");
    el.setAttribute("aria-label", t("copyLink"));
  }, 1500);
}

// The wheel turns the volume, a notch at a time.
let wheeled = 0;
bar.addEventListener(
  "wheel",
  (event) => {
    if (!state || state.stage !== "ready" || event.deltaY === 0) return;
    const now = Date.now();
    if (now - wheeled < 40) return;
    wheeled = now;
    const step = event.deltaY < 0 ? 0.05 : -0.05;
    const next = Math.round(Math.min(1, Math.max(0, state.volume + step)) * 100) / 100;
    state = { ...state, volume: next };
    Player.SetVolume(next);
  },
  { passive: true },
);

// ---------- start ----------

$("bar-cover").replaceWith(art);
setIcon(button("previous"), "previous");
setIcon(button("next"), "next");
setIcon(button("link"), "link");

// The window is made to fit the bar, whatever the size, the view and the language make it.
let told = 0;
new ResizeObserver(() => {
  const width = Math.ceil(bar.getBoundingClientRect().width);
  if (width > 0 && width !== told) {
    told = width;
    Shell.SetBarWidth(width);
  }
}).observe(bar);

start({
  name: "bar",
  onState: render,
  onPrefs(prefs) {
    const s = prefs.settings;
    bar.dataset.size = s.barSize;
    bar.dataset.view = s.barView;
    button("previous").hidden = !s.buttons.previous;
    button("toggle").hidden = !s.buttons.play;
    button("next").hidden = !s.buttons.next;
    button("favorite").hidden = !s.buttons.favorite;
    button("link").hidden = !s.buttons.copyLink;
  },
});
