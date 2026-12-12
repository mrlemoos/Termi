# 0004. Share terminal sessions between splits and board

Status: accepted
Date: 2026-12-12
Deciders: Leo

## Context

Termi has one live session per pane. The tab list numbers panes by their current order. Closing a tab can change the number of every tab after it. The board must display panes across screens and let users move them independently of their split layout.

## Decision

The board and split view use the same live sessions. Each view owns its layout. Board placement and focus target the session instance ID. Number shortcuts resolve against the current tab list before targeting the ID. Restore board placement only for sessions matched during session restore.

## Alternatives

### Separate board sessions

Separate sessions would isolate board activity, but users would need to explicitly move work onto the board or restart it there. A view toggle gives immediate access to the shells already running.

### Store placement by tab number

A tab number is useful for keyboard access. It changes when an earlier tab closes, so storing placement by number would give another session the old pane's position.

## Consequences

- Switching views preserves live shells and their working state.
- Closing a pane removes it from both views.
- Restore must drop stale placements before an unused ID can be allocated again.

## Evidence

- Leo approved shared sessions and explicitly required session instance IDs because closing a tab changes its shortcut index.
- [main.rs](../../src/main.rs) holds the tabs and split layouts separately. [session.rs](../../src/session.rs) stores saved tab IDs and screen layouts.

## Linked specs

- [Terminal board](../specs/terminal-board.md)
