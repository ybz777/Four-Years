# Desktop build

Four Years is a React, TypeScript, and Vite game. The standalone Windows build uses Electron. The renderer has no Node access. Saves go through a preload bridge that can only read and write keys matching `four-years-*` style names.

## Commands

Development in the browser:

```
npm run dev
```

Production web build:

```
npm run build
```

Windows folder build:

```
npm run pack
```

If the project lives in a OneDrive folder, Windows may lock `release\win-unpacked.tmp`. Pack to a local folder instead. In PowerShell, quote the output override:

```
npm run build
npx electron-builder --win --dir --config.directories.output="C:\Users\aaron\four-years-release"
```

Windows installer:

```
npm run dist:win
```

If OneDrive locks the project `release` folder, write the installer outside the repo:

```
npm run build
npx electron-builder --win nsis --config.directories.output="C:\Users\aaron\four-years-release"
```

The installer is `FourYears-0.2.0-Setup.exe`. It is separate from the unpacked folder build. The installer can create a desktop shortcut and a Start Menu shortcut, and it can be uninstalled from Windows Settings or the Start Menu. Uninstalling leaves saves in `%APPDATA%\Four Years\saves\`.

Run the packaged game:

```
release\win-unpacked\Four Years.exe
```

After a local pack, run:

```
C:\Users\aaron\four-years-release\win-unpacked\Four Years.exe
```

`npm run desktop` launches Electron against an existing `dist` build. Browser development still uses `npm run dev` and does not require Electron.

## Save location

Packaged Windows saves live in:

```
%APPDATA%\Four Years\saves\
```

Each key is one JSON file, for example `four-years-save-v1.json` for slot 1. Slot 2 and 3 use `four-years-save-slot-2.json` and `four-years-save-slot-3.json`. Settings use `four-years-settings.json`. Audio preferences use `four-years-audio.json`.

Writes go to a temporary file, are read back, then replace the previous file. The previous valid save is also kept as `four-years-autosave-<slot>`.

The browser build still uses `localStorage` for development. On the first desktop launch, existing `four-years-*` browser keys are copied into the file store only when that file does not already exist.

## Steam Cloud

Steam Cloud is not implemented. There is no Steamworks integration in this build.

When Steamworks is added, a reasonable Auto-Cloud setup is:

- Root: `WinAppDataRoaming`
- Subdirectory: `Four Years/saves`
- Pattern: `*.json`

Do not enable cloud sync for temporary `.tmp` files. The desktop writer replaces saves atomically and does not leave `.tmp` files behind after a successful write.

## Offline play

The packaged game loads its own `dist` files. It does not need a development server or an internet connection. Steam services are not contacted.
