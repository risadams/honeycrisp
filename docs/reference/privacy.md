# Privacy

Honeycrisp plays through Apple's own web player, and keeps what it knows about you on your computer.

## Signing in

You sign in on Apple's page, in a window Honeycrisp opens for it. What you type there goes to Apple. Honeycrisp never sees your password.

## How it talks to Apple Music

Honeycrisp is four windows. Three are its own: the bar, the panel and Settings. The fourth holds `music.apple.com` and stays out of sight except while you sign in.

Playing, searching, reading your playlists and hearting a song all go through that page, the way they would in a browser. Honeycrisp has no server of its own, and nothing in its own code sends anything anywhere else. The bar and the panel do fetch cover pictures, from the web addresses Apple Music gives for them.

Honeycrisp listens to that one window only, and only while its page is `https://music.apple.com`. The page gets no use of your microphone, camera, location, notifications or clipboard contents.

## What's kept on your computer

| What | Where | What's in it |
| :--- | :--- | :--- |
| Settings | `%APPDATA%\Honeycrisp\settings.json` | The choices you made in the Settings window, and where you dragged the bar |
| Log | `%LOCALAPPDATA%\Honeycrisp\honeycrisp.log` | What the app did, with error codes. It starts afresh once it passes a megabyte |
| Your Apple Music sign-in | `%LOCALAPPDATA%\Honeycrisp\WebView2` | Held by WebView2, the part of Windows that shows Apple's page. The same folder holds small things the panel remembers, such as the tab you used last |

Uninstalling Honeycrisp offers to remove all of it. To do it by hand, untick **Start with Windows** if you ticked it, quit Honeycrisp, and delete the two `Honeycrisp` folders.

> [!WARNING]
> A log made with `--verbose` also holds what the Apple Music page reports, which can name songs. The ordinary log keeps to codes.

## What you send yourself

- **Copy diagnostics** puts a report on your clipboard and nowhere else. It holds times and error codes, never your songs or your account. You choose where to paste it.
- **Copy link** puts the address of the song that's playing on your clipboard.

## This website

These docs use no analytics and no cookies, and their search runs in your browser. The site keeps two things in your browser's own storage: the theme you picked, and which version of the docs you last read. Neither is sent anywhere.

## Apple

Apple Music is a trademark of Apple Inc. Honeycrisp is not affiliated with Apple or endorsed by it.

## Goes with

- [Signing in](../signing-in.md)
- [Settings](settings.md)
- [What it doesn't do](limits.md)
