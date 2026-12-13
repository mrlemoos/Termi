<p align="center">
  <img src="assets/termi-icon.png" alt="Termi icon" width="112">
</p>

<h1 align="center">Termi</h1>

<p align="center"><strong>Your agents are working. You don't have to watch them.</strong></p>

<p align="center">
  A macOS terminal built for coding with agents.<br>
  Keep your sessions in view, review requests and get back to what you were doing.
</p>

<p align="center">
  <a href="https://github.com/mrlemoos/Termi/releases/latest/download/Termi.zip"><strong>Download for Mac</strong></a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="https://mrlemoos.dev/termi">Explore Termi</a>
  &nbsp;&nbsp;·&nbsp;&nbsp;
  <a href="#install">Install with Homebrew</a>
</p>

<p align="center">
  <a href="https://github.com/mrlemoos/Termi/releases/latest"><img src="https://img.shields.io/github/v/release/mrlemoos/Termi?style=flat-square&label=release" alt="Latest release"></a>
  <a href="https://github.com/mrlemoos/Termi/actions/workflows/release.yml"><img src="https://img.shields.io/github/actions/workflow/status/mrlemoos/Termi/release.yml?branch=main&style=flat-square&label=build" alt="Release workflow status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache%202.0-blue?style=flat-square" alt="Apache 2.0 licence"></a>
  <img src="https://img.shields.io/badge/macOS-Apple%20silicon-333333?style=flat-square&logo=apple" alt="macOS on Apple silicon">
</p>

<p align="center">Free and open source · Bring your own agents</p>

<p align="center">
  <img src="assets/terminal-board.webp" alt="Termi board with two terminal panes beside a Markdown release checklist" width="900">
</p>

<p align="center">Press <kbd>⌘G</kbd> to put your live terminals and Markdown notes on one zoomable board.</p>

<p align="center">Works with Claude Code, Codex, Grok and Cursor CLI.</p>

## More building. Less tab watching.

You have a few agents running. One is working, one has finished and another needs permission. Termi keeps track of them in a companion at the top of your Mac, even when you're in another app.

Open the session board to see what's happening, jump back to a pane or review a request. Recognised Claude Code and Codex command prompts show the command itself, with syntax highlighting, so you can allow it once or deny it from the panel.

<p align="center">
  <a href="assets/agent-sessions.mp4"><img src="assets/agent-sessions.gif" alt="Termi's agent session board showing command review and permission controls" width="760"></a>
</p>

<p align="center"><a href="assets/agent-sessions.mp4">Watch the full preview</a> · Example sessions, recorded without executing commands</p>

The companion can notify you when an agent needs input or finishes. Optional spoken updates use macOS speech and stay on your Mac. Agent accounts, subscriptions and model access are separate.

## A terminal that stays out of your way

<p align="center">
  <img src="assets/terminal-glass.webp" alt="Termi with a file tree and stacked terminal panes in glass mode" width="900">
</p>

Termi puts your shell first. Tabs, split panes and a file tree keep projects organised without filling the window with chrome. Drag a file from the tree into the terminal to insert its `@path`.

Open a Markdown file to read it in place, switch to source to edit it, or add notes to specific lines and send them to your agent as a review prompt. When you return, Termi can restore your tabs, directories, splits and supported agent sessions.

<p align="center">
  <img src="assets/agent-panel.png" alt="Termi's native companion displaying agent sessions" width="680">
</p>

The companion also controls Apple Music and Spotify, and can keep your Mac awake while work runs. It follows the active player and uses album colours in glass wave mode.

## Make it yours

Choose your font and theme, adjust the glass opacity, or turn on the optional CRT filter for scanlines and phosphor glow. Your terminal can be quiet and clear, or look like this:

<p align="center">
  <img src="assets/crt-desktop.jpg" alt="Termi running with its optional CRT filter on a macOS desktop" width="900">
</p>

## Install

[Download Termi for Apple silicon](https://github.com/mrlemoos/Termi/releases/latest/download/Termi.zip), or install with Homebrew:

```sh
brew tap mrlemoos/termi https://github.com/mrlemoos/Termi
brew install --cask termi
```

Launch Termi, open your shell and run an agent you already use. The [user guide](docs/user-guide.md) covers settings, notifications, Finder integration, permission requests and session restoration.

## Get around

| Shortcut | Action |
| --- | --- |
| `⌘T` / `⌘W` | Open or close a tab |
| `⌘1`–`⌘9` | Jump to a tab |
| `⌘B` | Toggle the file tree |
| `⌘,` | Open settings |
| `⌘E` | Switch between Markdown preview and source |
| `⌘'` | Add a note to a source line |
| `⌘↵` | Send editor notes to the agent |

## For developers

Termi is built in Rust with an embedded TypeScript companion. The generated companion JavaScript is committed and embedded in the binary, so running the app does not require a JavaScript runtime.

```sh
# Run the terminal
cargo run

# Check and build the companion after changing its TypeScript
bun install --frozen-lockfile
bun run typecheck
bun run companion:test
bun run companion:build

# Check the Rust application
cargo test
cargo build
```

`sh scripts/bundle.sh` builds a local app and zip in `dist/` and updates the Homebrew cask. See the [developer and user guide](docs/user-guide.md#build) for signing, release details and the macOS companion smoke test.

Agent status is detected from the foreground process and terminal screen, with optional hooks as a fallback. Permission recognition depends on CLI prompt wording and layout; unsupported requests stay in Termi. See [agent integration](docs/user-guide.md#agents) for hook configuration and the [permission guide](docs/user-guide.md#agent-sessions-and-permissions) for its limits.

## Licence

[Apache 2.0](LICENSE). Termi includes MesloLGS Nerd Font Mono; its [licence](assets/MESLO-LICENSE.txt) is included in the repository.
