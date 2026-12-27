# Signing in

You sign in once, on Apple's own page. Your password never passes through Honeycrisp.

## What you need

An Apple Music subscription. The sign-in panel says so too: "Apple Music subscription required".

## Sign in

1. **Click the bar where it says "Sign in to Apple Music".** If Honeycrisp lives in the tray, click the apple by the clock instead. The panel opens.

   ![The panel before you sign in, with the words Sign in to Apple Music, a Sign in button and the line Apple Music subscription required](img/signin-light.webp#gh-light-mode-only)
   ![The panel before you sign in, with the words Sign in to Apple Music, a Sign in button and the line Apple Music subscription required](img/signin-dark.webp#gh-dark-mode-only)

2. **Choose Sign in.** The panel closes, and a window called "Apple Music" opens in the middle of your main screen. It's Apple's own page.
3. **Sign in the way Apple asks.** What you type goes to Apple's page. Honeycrisp plays no part in it.
4. **Wait for the window to go.** When Apple says you're in, the window leaves the screen and the panel opens with your playlists.

If you close the Apple Music window without signing in, Honeycrisp puts it away again and nothing changes. Choose **Sign in** to try again.

## Where your sign-in is kept

It's held by WebView2, the part of Windows that shows Apple's page, in `%LOCALAPPDATA%\Honeycrisp\WebView2`. It stays there when Honeycrisp closes.

## Signing out

Open [Settings](reference/settings.md) and choose **Sign out**. The button only shows while you're signed in.

> [!CAUTION]
> Signing out makes the panel forget your playlists, your favorites and what it had open. To get them back you sign in again on Apple's page.

## No subscription?

You can still look around. `.\run-dev.ps1 -Preview` skips sign-in and plays 30-second previews. [Getting it](getting-it.md) says how.

## If it doesn't work

The panel says "Starting Apple Music" for a few seconds the first time. If it stays that way, or nothing happens when you choose **Sign in**, see [When something's wrong](reference/troubleshooting.md).

Next: [A tour](tour.md).
