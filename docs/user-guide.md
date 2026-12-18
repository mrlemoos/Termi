<h1 align="center">Termi</h1>

<p align="center"><a href="https://mrlemoos.dev/termi">mrlemoos.dev/termi</a></p>

<p align="center"><img src="../assets/screenshot.png" alt="Termi window" width="800"></p>

macOS terminal for coding agents. No chrome: traffic lights only appear when you hover the top edge.

## Install

Download the app from [mrlemoos.dev/termi](https://mrlemoos.dev/termi), or use Homebrew:

```sh
brew tap mrlemoos/termi https://github.com/mrlemoos/Termi
brew install --cask termi
```

In Finder, right-click selected files or folders and choose **Services → Open in Termi**. Folders open as new tabs; files open their parent folder. Selecting several files in the same folder opens one tab. Launch Termi once after installing or updating to register the Service. If it is hidden, enable it in System Settings → Keyboard → Keyboard Shortcuts → Services.

Agent notifications use Termi's name and icon. macOS asks for permission when Termi first sends a notification. Notification preferences are in System Settings → Notifications → Termi; ⌘, toggles them inside Termi. Native notifications require the bundled app, so `cargo run` does not send them.

## Keys

| Key | Action |
|-----|--------|
| ⌘T / ⌘W | new / close tab |
| ⌘1…⌘9 | jump to tab (the top bar shows them) |
| ⌘B | file tree. Click a file to open it (in nvim when installed, see below), drag it onto the terminal to insert `@path` |
| ⌘C / ⌘V | copy selection / paste |
| ⌘, | settings (↑↓ move, space toggle, esc close). Saved to `~/.config/termi/settings` |

Glass mode supports wave or still light. In settings, glass opacity ranges from 0.0 clear to 1.0 solid; ←→ adjusts by 0.01. The default is 0.86.

### Music and keep awake

A black companion wraps the Mac's camera notch, across apps and Spaces. Hover opens it promptly, with a separate softer fade for album colours and Liquid Glass edges. Controls sit below the camera housing. The pin keeps it open. Displays without a notch use a top-centred panel. Older systems use a blurred material. It uses SF Pro, SF Symbols, album artwork and centred playback controls. Reduce Motion stops the glass animation and makes expansion immediate.

While an agent works, its animated tab avatar and task duration appear to the right of the notch. The timer follows the active working agent, or another running agent when the selected tab is idle. It starts when work is detected, pauses for input and resets when a task finishes. Tab changes preserve each running timer. The avatar uses the same drawing commands and animation clock as the terminal tab.

Apple Music and Spotify playback are detected automatically. macOS may ask for Automation permission. If both play, the companion keeps following its current player until that player pauses or closes. Previous, play/pause and next control that player. When nothing plays, the music section disappears; missing artwork never produces a placeholder icon. Other players are not supported yet. Playback stays local; Spotify artwork downloads directly from the artwork URL supplied by Spotify.

With `translucent light` set to `wave`, Termi uses the playing album's colours. Paused playback, missing artwork or an unavailable player restores the existing gradient. Still and off modes keep their existing appearance.

`caffeinate` keeps the Mac and display awake. Choose the coffee cup, `25m`, `1h` or `2h`; the power button restores normal sleep. Timed sessions show the remaining time. Assertions end when the companion or Termi exits, and never resume automatically. This does not prevent lid-close sleep.

The close button hides the companion until Termi restarts. To reopen it, toggle `music and caffeinate companion` off and on in ⌘,. That setting also disables the companion persistently.

### Agent sessions and permissions

<p align="center"><a href="../assets/agent-sessions.mp4"><img src="../assets/agent-sessions.gif" alt="Native Liquid Glass session cards, shell syntax highlighting, and keyboard approval and denial" width="640"></a></p>

[Watch the native preview video](../assets/agent-sessions.mp4). Recorded with example sessions; no commands were executed. The GIF and video are silent.

Expand the companion and choose `agents` to inspect sessions across Termi panes. When agents need input, the compact companion shows a clickable `!` count. A Liquid Glass panel shows session cards, progress and focused permission requests. `Open in Termi` returns to the selected pane. The panel fits up to three cards per page, with fewer cards on short displays and previous/next controls when needed. ↑↓ selects sessions, Tab moves between controls, and Esc or ⌘W closes the panel. Arrow keys scroll normally when the requested command has focus.

The panel opens beneath the companion and keeps it expanded until dismissal. It uses native Liquid Glass, SF typography, status badges and a visual-effect fallback on older macOS versions. Its entrance can reverse immediately; Reduce Motion removes travel. Reduce Transparency supplies an opaque surface and Increase Contrast strengthens its outline.

Select a session to review a permission request. Recognised numbered Claude Code and Codex command prompts offer `Allow once` and `Deny`. The card shows the complete extracted command with shell syntax colours in a recessed field, without a terminal transcript or CLI menu. Executables, flags, strings, variables and operators have distinct colours; highlighting never changes the command text. Requests whose command cannot be extracted stay in Termi. With the panel focused, ⌘↵ allows once and ⌘⌫ denies. Responses require the same live screen and foreground process; changed prompts require another selection, and a lost connection disables responses. Screen recognition is conservative and depends on the CLI's wording and layout. There is still a small race between checking a terminal screen and the agent consuming input; this is not a request-ID-based agent API.

Enable `speak agent updates locally` in ⌘, for short completion and input-needed announcements through macOS speech. It starts off. Announcements name the agent and session, stay local and do not read terminal content aloud. Existing sessions are silent at startup; transitions trigger announcements. The board and speech cover agents running inside Termi only.

On macOS, settings includes a CRT filter with curved edges, scanlines, phosphor glow, slight colour fringing and a vignette. The picture sits inside a curved black border; pointer positions follow the distortion. It starts off; space or ←→ toggles it immediately. The choice is saved as `crt=true` or `crt=false`. Glass keeps its transparency inside the picture. CRT uses one extra GPU render pass while enabled, with no animation or continuous repaint. The texture pass follows [Rio's filtering approach](https://rioterm.com/docs/features/retroarch-shaders), using a built-in WGSL shader rather than RetroArch presets.

The first launch asks whether Termi opens on a clean slate or picks up the last close. ⌘, changes that later, on the row `when termi opens`. Pick up reopens each tab in its directory, with the same splits, and continues a claude, codex, grok, or cursor session that was in front. The layout is `~/.config/termi/session`.

### Opening files in nvim

With Neovim installed, files picked in the tree open in nvim, with your tree-sitter highlighting, LSP and keys. Termi looks for `nvim` on `$PATH`, then in Homebrew, MacPorts, Nix, `~/.local/bin` and `~/bin`.

- An nvim running in the active pane gets the file. Otherwise one running in another pane on the screen gets it, and that pane takes focus. Termi talks to nvim's default server socket, so no nvim config is needed. A `:terminal` window, such as an agent running inside nvim, stays open; the file opens in the previous window.
- With no nvim on the screen, Termi splits the pane and starts `nvim` on the file in the new split's shell. Quitting nvim leaves you at the prompt.
- Markdown still opens in Termi's reader, for preview and review notes.

Set `open tree files in` to `termi` in ⌘, to always use the built-in editor. Termi also uses it when nvim is not installed, or when the built-in editor has unsaved changes.

### Editor

| Key | Action |
|-----|--------|
| ⌘S | save |
| ⌘E | toggle Markdown preview/source |
| ⌘' or click line number | add note to that source line |
| ⌘↵ | paste every note into the agent as a review prompt |
| Esc | close |

`.md` and `.markdown` files open in preview. Click `preview | source` or press ⌘E to edit raw Markdown. Preview includes unsaved edits; ⌘S saves the source. Switching views preserves edits and review notes. Notes can be added in source only.

Preview renders headings, emphasis, lists, links, fenced code, tables and read-only task lists in terminal fonts. Emphasis is underlined. Fenced code is syntax-highlighted. The fence tag is a language name or file extension; unknown tags stay one color. [built-in grammars](snippets.md) has one sample per built-in grammar. The editor uses the same grammars, from the file extension or the file name. Images show `[Image: alt text]` or `[Image: no alt text]`; HTML shows `[HTML: not rendered]`. Images aren't fetched and HTML isn't executed.

Web links open in your browser. Relative Markdown links open in Termi, starting at the top of the file. File navigation, including the tree, blocks while edits are unsaved. Save, then select the destination again; or press Esc twice to discard and close first.

## Agents

claude, codex, grok, and cursor-agent are detected from the tab's foreground process. Each one gets its own mascot.

Agent state is read from the screen. Hooks are a fallback: any hook can write `idle`, `working`, or `input` to `$TERMI_STATE_DIR/$TERMI_TAB`.

Claude Code example (`~/.claude/settings.json`):

```json
{
  "hooks": {
    "UserPromptSubmit": [{ "hooks": [{ "type": "command", "command": "[ -n \"$TERMI_TAB\" ] && echo working > \"$TERMI_STATE_DIR/$TERMI_TAB\" || true" }] }],
    "Notification":     [{ "hooks": [{ "type": "command", "command": "[ -n \"$TERMI_TAB\" ] && echo input > \"$TERMI_STATE_DIR/$TERMI_TAB\" || true" }] }],
    "Stop":             [{ "hooks": [{ "type": "command", "command": "[ -n \"$TERMI_TAB\" ] && echo idle > \"$TERMI_STATE_DIR/$TERMI_TAB\" || true" }] }]
  }
}
```

## Build

- Dev: `cargo run`
- Companion development: `bun install --frozen-lockfile`, `bun run typecheck`, `bun run companion:test`, `bun run companion:build`. The generated JavaScript is committed and embedded in the Rust binary, so installed apps and `cargo run` need no JavaScript runtime. Rebuild it after changing companion TypeScript. `bun run companion:smoke` checks AppKit artwork extraction, button actions and caffeinate start/stop on a logged-in macOS desktop.
- Release: every push to `main` runs tests and builds an Apple Silicon app, publishes `Termi.zip` to a GitHub production release, and commits its version and SHA-256 to `Casks/termi.rb`. The version uses Cargo's major/minor and adds the workflow run number to its patch. The cask update uses GitHub's token, so it does not trigger another release. Failed runs can be rerun from Actions.
- Local bundle: `sh scripts/bundle.sh` builds `dist/Termi.app` and `dist/Termi.zip`, then updates `Casks/termi.rb`. Set `RELEASE_VERSION` to override the Cargo version.
- Set `SIGNING_IDENTITY` to your certificate name or SHA-1 to sign the local bundle. Without it, bundles use ad hoc signing. Downloads need a Developer ID Application certificate and notarisation to pass Gatekeeper.

## License

Apache 2.0, see `LICENSE`.

The MesloLGS Nerd Font Mono is compiled into the binary (Apache 2.0, see `assets/MESLO-LICENSE.txt`).
