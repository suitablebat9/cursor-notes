# Cursor Notes

[Download website](https://software.pcb-studios.com/cursor-notes/) · [Existing download URL](https://cursor-notes.pcb-studios.com/) · [DMG releases and checksums](https://github.com/suitablebat9/cursor-notes/releases/latest)

A compact translucent Mac notes popup. Press **⌘⇧N** and start typing. Notes save locally as you type.

- **List icon:** earlier notes.
- **Trash icon beside a note:** delete that note. **Undo arrow:** recover the last deletion, including after restarting.
- **Plus icon / ⌘N:** new note.
- **Gear icon:** choose reopening behavior, or click **Open shortcut** and press your preferred key combination. Escape cancels recording. Unavailable shortcuts keep the previous binding.
- **Escape:** dismiss. Click outside to dismiss too.
- **Menu bar pencil:** open, start at login, or quit.

Notes use macOS Keychain-backed encryption, with atomic writes after a short typing pause. Closing the popup or quitting flushes pending saves. If saving fails, keep the app open and use Retry; your text remains in the editor. No network or Accessibility permission is required.

Deleted notes remain in encrypted local storage for Undo; deletion does not permanently erase their contents.

Installed at `/Applications/Cursor Notes.app`. Local data is in `~/Library/Application Support/Cursor Notes/`. Keep your macOS Keychain available to read encrypted notes. This app does not sync or back up notes to a cloud service.

## Build

Apple Silicon Mac, Bun, Xcode command-line tools:

```sh
bun install
bun node_modules/electron/install.js
bun test
bun run typecheck
bun run build
```

The bundle is ad-hoc signed, not Apple notarized. The build signs in temporary staging because file-provider metadata in Documents can invalidate loose bundle verification.
