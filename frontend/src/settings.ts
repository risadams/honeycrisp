// The Settings window. Every control saves as soon as it changes; there is no Save button.

import { Player, Prefs, Shell } from "../bindings/github.com/risadams/honeycrisp";
import type { Settings } from "../bindings/github.com/risadams/honeycrisp/internal/settings";
import { start, type PrefsView } from "./app";
import { t } from "./i18n";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const radios = ["home", "theme", "accent", "barSize", "barView"] as const;
const language = $<HTMLSelectElement>("language");
const startup = $<HTMLInputElement>("startup");

let current: Settings | null = null;

/** Sets the controls from the settings. */
function show(view: PrefsView): void {
  const s = view.settings;
  current = s;
  for (const name of radios) {
    for (const input of document.querySelectorAll<HTMLInputElement>(`input[name=${name}]`)) input.checked = input.value === s[name];
  }
  for (const input of document.querySelectorAll<HTMLInputElement>("input[data-button]")) {
    input.checked = s.buttons[input.dataset.button as keyof Settings["buttons"]];
  }
  language.value = s.language;
  startup.checked = s.startup;
  $("version").textContent = `Honeycrisp ${view.version}`;
}

/** Reads the controls back into settings. */
function read(): Settings | null {
  if (!current) return null;
  const next: Settings = { ...current, buttons: { ...current.buttons } };
  for (const name of radios) {
    const picked = document.querySelector<HTMLInputElement>(`input[name=${name}]:checked`);
    if (picked) next[name] = picked.value;
  }
  for (const input of document.querySelectorAll<HTMLInputElement>("input[data-button]")) {
    next.buttons[input.dataset.button as keyof Settings["buttons"]] = input.checked;
  }
  next.language = language.value;
  next.startup = startup.checked;
  return next;
}

document.addEventListener("change", async (event) => {
  if (!(event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement)) return;
  const next = read();
  if (!next) return;
  const note = $("startup-note");
  note.textContent = "";
  try {
    show(await Prefs.Set(next));
  } catch {
    // The one thing that can be refused is the startup entry. Show what is really set.
    show(await Prefs.Get());
    note.textContent = t("startupFailed");
  }
});

$("diagnostics").addEventListener("click", async () => {
  if (!(await Shell.CopyDiagnostics())) return;
  const label = $("diagnostics-text");
  label.textContent = t("copied");
  setTimeout(() => (label.textContent = t("copyDiagnostics")), 1800);
});

$("sign-out").addEventListener("click", () => Player.SignOut());
$("back").addEventListener("click", () => Shell.CloseSettings());

start({
  name: "settings",
  onState(state) {
    // Sign out only means something to someone who is signed in.
    $("sign-out").hidden = !(state.stage === "ready" && state.authorized);
  },
  onPrefs: show,
});
