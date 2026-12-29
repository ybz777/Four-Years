# Steam preparation

Steam integration is **not** complete. Nothing in this build has been tested inside a Steam client, with Steamworks, or on a Steam Deck.

## What the current build already supports

- The game runs offline. Fonts and translations are bundled. There are no network calls during play.
- The browser build saves in `localStorage`. The Windows build saves JSON files under `%APPDATA%\Four Years\saves\`. See `docs/DESKTOP.md`.
- Three save slots, an autosave of the previous write, and recovery when the newest save is unreadable.
- Keyboard: number keys choose, `P` opens the phone, `A` toggles Auto, `Escape` goes back inside the phone and otherwise closes overlays.
- Windowed browser layout scales with text size. No controller mapping exists yet.

## What still needs a real Steam environment

- Steamworks achievements, cloud saves, and overlay. No achievement system is implemented.
- A Windows Electron build exists. It has not been tested inside the Steam client.
- Steam Deck verification: resolution, controller glyphs, and suspend/resume.
- Store page assets, age rating, and the content-warning disclosure for mature themes.

Do not mark the game as Steam-ready until those checks have been run on the actual client.
