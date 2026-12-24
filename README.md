# Cursor Keep

Cursor Keep is a small macOS note editor that opens beside the pointer. Press **⌘⇧N** to start writing. Notes save automatically on your Mac.

[Download Cursor Keep](https://software.pcb-studios.com/cursor-keep/) · [Releases and checksums](https://github.com/suitablebat9/cursor-keep/releases/latest)

![Cursor Keep with a sample note and the bottom toolbar](site/assets/app-preview.png)

## Install

Requires an Apple Silicon Mac running macOS 13 or later. An Intel build is not available.

1. Download the DMG from the website or [GitHub releases](https://github.com/suitablebat9/cursor-keep/releases/latest).
2. Open the DMG and drag Cursor Keep to Applications.
3. Open Cursor Keep and press ⌘⇧N to write a note.

The app is locally signed but not Apple-notarized. If macOS blocks it, only approve it if you trust the source. See [Apple's instructions for opening an app from an unidentified developer](https://support.apple.com/guide/mac-help/open-a-mac-app-from-an-unidentified-developer-mh40616/mac).

The [previous download address](https://cursor-notes.pcb-studios.com/) also remains available.

### Upgrade from Cursor Notes

Cursor Keep retains the original bundle identifier, note storage and Keychain identity. Your notes, deleted-note history and saved shortcut stay in place.

1. If Start at login is enabled in Cursor Notes, turn it off, then quit Cursor Notes.
2. Install and open Cursor Keep. Check that your existing notes and shortcut are available. macOS may ask for permission to access the existing Cursor Notes Keychain entry.
3. After confirming your notes are present, remove only the old Cursor Notes application from Applications. Keep the original data directory and its Keychain entry. Re-enable Start at login in Cursor Keep if you used it before.

Do not run both apps together. If your notes cannot be read, keep your existing data and Keychain entry intact rather than resetting them.

## Use

- **⌘⇧N:** open or dismiss the popup. Escape or clicking outside also dismisses it from the editor.
- **Notes:** open the list to select an earlier note. Use the trash icon beside a note to delete it, or Undo to restore the last deletion, even after restarting.
- **New note / ⌘N:** start a new note.
- **Settings:** choose whether the popup reopens the last note or starts a new one. Select Open shortcut to record a shortcut; Escape cancels recording. If the shortcut is unavailable, the previous binding is preserved.
- **Menu bar pencil:** open Cursor Keep, change whether it starts at login, or quit.

## Storage and recovery

Notes use macOS Keychain-backed encryption and atomic file writes. Pending edits are saved when the popup closes or the app quits. No network connection or Accessibility permission is required. Notes do not sync or back up to a cloud service.

- Local data directory: `~/Library/Application Support/Cursor Notes/` (the original storage path). Keep your macOS Keychain available to read encrypted notes.
- Deleted notes remain in encrypted local storage for Undo; deleting a note does not permanently erase it.
- If saving fails, leave Cursor Keep open and select Retry. Unsaved text remains in the editor and the previous saved file is preserved.

## Build from source

Requires an Apple Silicon Mac, [Bun](https://bun.sh/), Git and Xcode command-line tools.

```sh
git clone https://github.com/suitablebat9/cursor-keep.git
cd cursor-keep
bun install --frozen-lockfile
bun node_modules/electron/install.js
bun test
bun run typecheck
bun run build
```

The build creates `dist/Cursor Keep.app`, with an ad-hoc signature and no Apple notarization. You can also create a DMG with `bun run dmg` after building. The DMG and its SHA-256 checksum are written to `dist/`.

For the download website, run `bun run site:build` from the repository root. It generates static files in `site/dist/` and uses the release recorded in `site/release.json` for the installer link.
