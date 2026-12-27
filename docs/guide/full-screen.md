# Full screen and presentations

The bar steps aside while a full-screen app or a presentation has the screen, and comes back when it's over.

## When it steps aside

Honeycrisp asks Windows a few times a second what the screen is being used for. It moves the bar out of sight when Windows answers one of these:

- An app is running full screen.
- A full-screen Direct3D app, such as a game, has the screen.
- Presentation mode is on.

When Windows stops saying so, the bar goes back to its place on the taskbar. That takes under a second.

## What carries on

Only the bar moves. The music keeps playing, and nothing is paused or muted for you. The tray icon stays where Windows puts it.

To pause while you present, do it before you start, or from the tray icon's menu.

## When the taskbar hides itself

If your taskbar is set to hide automatically, the bar goes with it. When the taskbar slides back, the bar returns within a moment.

## Nothing to set

There's no setting for any of this, and no list of apps to keep. Honeycrisp goes by what Windows reports.

> [!NOTE]
> A window that only fills the screen, such as a maximised browser, isn't full screen to Windows. The taskbar is still showing, so the bar is too.

## If the bar doesn't come back

- Check that **Lives in** is still set to **The taskbar** in [Settings](../reference/settings.md).
- Right-click the apple by the clock and see whether **Show on the taskbar** is ticked.
- If both are right, see [When something's wrong](../reference/troubleshooting.md).

## Goes with

- [The bar on the taskbar](bar.md)
- [The tray icon](tray.md)
- [Get your taskbar back](../walkthroughs/taskbar-back.md)
