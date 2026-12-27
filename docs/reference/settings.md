# Settings

Everything you can change is in one window, and every change applies at once.

## Opening it

- In the panel, choose **Settings** at the bottom right. The sign-in panel has the same link.
- Or right-click the apple by the clock and choose **Settings**.

![The Settings window, with Lives in, Theme, Ink, Bar size, Bar view, Hover buttons, Language and Startup](../img/settings-light.webp#gh-light-mode-only)
![The Settings window, with Lives in, Theme, Ink, Bar size, Bar view, Hover buttons, Language and Startup](../img/settings-dark.webp#gh-dark-mode-only)

There's no Save button. **Back to the player** closes the window and opens the panel. The foot of the window gives the version you're running.

## Every setting

| Setting | Choices | Starts as |
| :--- | :--- | :--- |
| **Lives in** | **The taskbar**: cover and song on the taskbar. **The tray**: only an icon by the clock | The taskbar |
| **Theme** | **Ink Paper** (light), **Ink Parchment** (dark), **Match Windows** | Ink Paper |
| **Ink** | **Rose**, **Teal**, **Plum**, **Sepia** | Rose |
| **Bar size** | **Small**, **Medium**, **Large** | Medium |
| **Bar view** | **Cover and text**, **Cover only** | Cover and text |
| **Hover buttons** | **Previous**, **Play**, **Next**, **Favorite**, **Copy link**, each ticked or not | All but **Copy link** |
| **Language** | English, Français, Español | English |
| **Startup** | **Start with Windows**, ticked or not | Not ticked |

**Theme** is for the panel and this window. The bar takes the taskbar's colours instead. **Language** changes the tray menu too.

If Windows refuses the startup entry, the tick goes back and the window says "Windows would not change the startup entry."

## The file behind it

Your choices are kept in `%APPDATA%\Honeycrisp\settings.json`. A fresh one looks like this:

```json
{
  "home": "bar",
  "theme": "light",
  "accent": "rose",
  "barSize": "m",
  "barView": "full",
  "buttons": {
    "previous": true,
    "play": true,
    "next": true,
    "copyLink": false,
    "favorite": true
  },
  "language": "en",
  "startup": false,
  "barOffset": 0
}
```

| Key | Values |
| :--- | :--- |
| `home` | `bar`, `tray` |
| `theme` | `light`, `dark`, `system` |
| `accent` | `rose`, `teal`, `plum`, `sepia` |
| `barSize` | `s`, `m`, `l` |
| `barView` | `full`, `cover` |
| `buttons.previous`, `buttons.play`, `buttons.next`, `buttons.favorite`, `buttons.copyLink` | `true`, `false` |
| `language` | `en`, `fr`, `es` |
| `startup` | `true`, `false` |
| `barOffset` | How far left of the tray icons the bar sits, in pixels at 100% scaling. Dragging the bar sets it |

None of the keys is required. A missing or unknown value falls back to its default.

> [!WARNING]
> Honeycrisp reads the file when it starts and writes it whenever a setting changes. Edit it only while Honeycrisp is closed, or your edit can be overwritten.

## Where it keeps things

| What | Where |
| :--- | :--- |
| Settings | `%APPDATA%\Honeycrisp\settings.json` |
| Log | `%LOCALAPPDATA%\Honeycrisp\honeycrisp.log` |
| Your Apple Music sign-in, held by WebView2 | `%LOCALAPPDATA%\Honeycrisp\WebView2` |

## Copy diagnostics

**Copy diagnostics** puts a short report on the clipboard for a bug report, and the button says **Copied** for a moment. The report holds the app's version, your Windows version, whether the player is ready and signed in, a line of your settings, the taskbar's size and place, and the times and error codes of the last problems. It holds nothing about your songs or your account.

## Sign out

**Sign out** shows only while you're signed in.

> [!CAUTION]
> Signing out makes the panel forget your playlists and favorites. You sign in again on Apple's page to get them back.

## Goes with

- [The bar on the taskbar](../guide/bar.md)
- [Signing in](../signing-in.md)
- [When something's wrong](troubleshooting.md)
