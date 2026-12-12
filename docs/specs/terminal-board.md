# Terminal board

Status: active
Domain: terminal sessions
Owner: Leo
Related ADRs: [0004](../adr/0004-shared-terminal-sessions.md)
Tickets: none

## Problem

Termi shows the split screen containing the active pane. The tab strip lists panes from other screens, but checking their output means switching screens. A board should show those live panes together and give users somewhere to keep notes beside the work.

Maestri demonstrates freely positioned terminal and note rectangles, drag and resize, and a viewport that pans and zooms. Its workspaces remember layouts and its notes are Markdown files. Termi's board uses the existing pane collection and locally saved Markdown notes. [Canvas](https://www.themaestri.app/en/docs/canvas) · [Workspaces](https://www.themaestri.app/en/docs/workspaces) · [Notes](https://www.themaestri.app/en/docs/notes)

## Intended behaviour

- Use ⌘G or View → Toggle Board to switch between the current split view and one board for all open panes. Both views use the same running sessions. Board edits leave split geometry and tab order intact.
- Move panes by their headers and resize from their bottom-right corners. Inside a pane, clicks, drags and scrolling keep their terminal behaviour. The canvas spans the window with no persistent toolbar. Cards use system typography around the monospace terminal content. The View menu and a canvas context menu offer Split View, New Note and Fit All. The canvas follows Translucent Light and its opacity setting. Wave uses artwork colours during playback when the companion provides them, and the default Wave colours otherwise. Still uses its static colours. Off uses the board’s static light or dark gradient.
- Drag or scroll over empty canvas to pan. Pinch or hold Option and scroll to zoom. Fit All (⌘0) frames every pane and note, including items outside the viewport. An empty board's Fit All returns to the default viewport.
- Use ⌘N to create a note, then edit, move or delete it on the canvas. Notes use Markdown. Edit mode offers bold, italic, inline code and strikethrough controls. Done shows the formatted note, including headings, lists and links. Existing plain-text notes keep their literal content. Explicit note actions act on the note. Terminal shortcuts keep their existing meaning and note typing goes only to the note.
- Resolve ⌘1 through ⌘9 against the current tab order, then reveal and focus the resulting session instance ID. Keep the viewport steady if the whole pane is already visible.
- Keep ⌘T and both split shortcuts. A successful spawn updates the split layout and adds a pane in free board space. When the board is open, it fits the new arrangement. ⌘W closes the active terminal session in both views. The existing final-pane close behaviour applies.
- Save positions, sizes, viewport and notes locally. Launch in split view. Reopen the board to see its saved viewport. Resume restores placement for successfully reopened panes. Continue to apply Termi's existing clean-slate and resume rules to terminals and agents.

## Acceptance checks

- [ ] Open two shells on separate screens. Both show live output on the board. Move and resize one, switch to splits and back, and verify its shell, working directory and board placement remain intact.
- [ ] Select terminal text by dragging inside a pane. Drag its header to move it. Scroll inside the terminal and confirm the board camera stays put.
- [ ] Place a pane and note beyond the viewport. Pan and zoom, then use Fit All. Both are visible. A tab shortcut reveals an off-screen pane and routes the next keystroke there.
- [ ] Place three panes, close the first, then use ⌘1. It focuses the former second pane at its own position. Surviving panes keep their placement and tab order.
- [ ] Create a pane with each existing creation shortcut from the board. Each appears once, and the split view shows the normal result. A failed spawn leaves no board item.
- [ ] Edit a multiline note while a shell is running. The shell receives none of that text. Quit and reopen to verify the note text, position and viewport. Delete the note and verify it stays deleted.
- [ ] Resume with a missing working directory or failed pane spawn. Keep valid panes and notes. A later pane that reuses a numeric ID receives fresh placement.
- [ ] Open a pre-board session with no board data, then repeat with malformed board data. Existing terminal restore works and the board can place the restored panes.

## Decisions and contracts

[ADR 0004](../adr/0004-shared-terminal-sessions.md) governs pane identity. Board geometry is keyed by the session instance ID represented by the existing tab ID. Persist the placement with the matching saved session identity. Discard unmatched placements before IDs can be allocated again, including on clean slate. Never resolve a saved placement through a shortcut number or array index.

Pan and zoom change the view of a pane. Resize changes its terminal grid. Avoid sending terminal resize events for camera movement alone. Coordinate transforms for drawing and hit-testing must agree.

Persist notes and the viewport independently of whether a pane reopens. Invalid board data must leave the existing session usable. A save failure should preserve the last valid saved board and leave current edits usable in memory.

## Test seam

App-level behavioural tests drive view switching, targeting and restore through the same decisions used by the UI. Follow the tab order and pane identity tests in [main.rs](../../src/main.rs) and the round-trip coverage in [session.rs](../../src/session.rs). The native macOS smoke check uses two live shells to verify input, resizing, dragging and zooming through the actual window.

## Validation

```sh
cargo test
cargo build
```

Native smoke verified two live shells, shortcut renumbering and note restore. The App-level egui test verifies that dragging a card header moves the card and leaves the camera in place. Record the remaining native smoke checks before marking complete. Run the close-and-renumber case in the smoke check as well.

## Exclusions

- Separate project boards, agent connections and orchestration.
- Linked files, drawings and embedded file trees.
- Cross-device or shared board state.

## Unresolved decisions

None. The first implementation uses two-column initial placement, 10–200% zoom and a 160 × 96 point minimum card size.
