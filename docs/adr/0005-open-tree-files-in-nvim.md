# 0005. Open tree files in Neovim when it is installed

Status: proposed
Date: 2026-12-18
Deciders: Leo

## Context

The ⌘B tree opened every file in Termi's built-in editor. That editor highlights with syntect grammars and has no modal navigation. Users with Neovim already have tree-sitter highlighting, LSP and their own keys configured there. Termi's Markdown reader has features nvim lacks: rendered preview and line notes sent to the agent as a review prompt (⌘↵).

Facts checked against nvim 0.13.0 on macOS:

- Every nvim serves RPC on a default socket, `$TMPDIR/nvim.$USER/<random>/nvim.<pid>.0`, with no user config.
- The TUI runs its server as an `--embed` child. The child is in its own process group with the TUI as parent. Matching the pane's foreground group against the server pid alone misses it.
- `nvim --server S --remote F` falls back to "Editing locally" when S is dead. From a GUI that starts a stray nvim with no terminal. `--remote-expr` exits non-zero instead.
- `--remote` replaces the current window, including a `:terminal` running an agent.

## Decision

Setting `editor` (row "open tree files in", values `nvim` or `termi`, default `nvim`).

With `nvim`, when an `nvim` binary is found (`$PATH`, then Homebrew, MacPorts, Nix, `~/.local/bin`, `~/bin` and bob), a file that is not Markdown opens:

1. In an nvim in the active pane, else in another pane on the same screen. The pane's foreground group must lead, parent or contain the socket's server pid. The file is sent with `--remote-expr` running `drop`, and steps off a terminal window first. That pane takes focus.
2. Otherwise in a new side-by-side split. Termi types ` 'nvim' -- 'path'` into the split's fresh shell. The leading space keeps it out of history where the shell ignores such lines. Quitting nvim leaves the shell.

Markdown, `editor=termi`, no nvim binary, or unsaved edits in Termi's editor keep the built-in editor.

## Alternatives

### Type `:edit` keystrokes into the pane

This depends on nvim's mode: insert, command-line, a terminal window or a pending operator. The RPC socket does not.

### Run nvim directly as the split's program

When nvim quits, the pane exits. It also needs shell-specific `-c` quoting to get the user's interactive `$PATH`, for Mason servers that need `node`. Typing into a fresh shell runs nvim in the same environment as typing `nvim` by hand.

### Open Markdown in nvim too

That loses the preview and agent review notes, which only Termi's reader provides.

## Consequences

- Tree clicks get the user's nvim setup with no Termi-specific config.
- This changes the default for existing users who have nvim installed. `editor=termi` restores the old behaviour.
- The typed command is visible briefly in the new split before nvim draws.
- `open_remote` waits up to 2s for nvim, on the UI thread.
- Socket discovery relies on nvim's default socket layout. If nvim changes it, Termi falls back to a new split rather than failing.

## Evidence

- `nvim::tests::opens_in_running_nvim`: TUI nvim on a pty in its own session. Finds the `--embed` server's socket from the TUI's group, opens a file from a `:terminal` window without replacing it, and fails on the dead socket.
- Manual checks of `--remote` versus `--remote-expr` on a dead socket, nvim 0.13.0.

## Linked specs

- None.
