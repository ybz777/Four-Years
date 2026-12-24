# Steam preparation

Steam integration is **not** complete. Nothing in this build has been tested inside a Steam client, with Steamworks, or on a Steam Deck.

## What the current build already supports

- The game runs offline. Fonts and translations are bundled. There are no network calls during play.
- Saves are local (`localStorage` in the browser build). `setSaveStorage` can point saves at a file store for a desktop shell.
- Three save slots, an autosave of the previous write, and recovery when the newest save is unreadable.
- Keyboard: number keys choose, `P` opens the phone, `A` toggles Auto, `Escape` closes overlays.
- Windowed browser layout scales with text size. No controller mapping exists yet.

## What still needs a real Steam environment

- Steamworks achievements, cloud saves, and overlay. No achievement system is implemented.
- A packaged Windows build (Electron, Tauri, or similar) with a file-backed save store.
- Steam Deck verification: resolution, controller glyphs, and suspend/resume.
- Store page assets, age rating, and the content-warning disclosure for mature themes.

Do not mark the game as Steam-ready until those checks have been run on the actual client.
