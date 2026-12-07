# 0002. Bind companion responses to reviewed terminal screens

Status: superseded
Superseded-by: [ADR 0003](0003-glass-session-panel.md)
Date: 2026-12-07
Deciders: Leo for feature scope; Codex for implementation

## Context

Termi already detects agent state and publishes task timers to its TypeScript/AppKit companion. The requested additions are a session board, keyboard permissions and optional spoken updates, inspired by HearAgent. Agent state includes arbitrary input requests, so a waiting state alone does not authorise a permission response.

A scoped independent review of approval races was recommended before release. No delegation was authorised or performed.

## Decision

Keep prompt recognition, board presentation and speech transitions in TypeScript. Rust owns the live PTY, publishes private local snapshots and checks responses before forwarding keys.

Recognise only explicit numbered one-off Claude Code and Codex permission menus with an identifiable selection and refusal option. Display the exact terminal screen for review. Require session selection again when its snapshot token changes. Navigate from the visible selected option using arrow keys and one Enter, rather than choosing a persistent permission or sending an extra Enter after a character shortcut.

Bind each response to the pane, per-session revision, foreground process group, command and exact live screen. Consume the action file once and reject duplicate revisions, scrolled screens, changed processes and stale connections. Shortcuts belong to the focused board, so they cannot approve requests while the user types into another application.

Use opt-in macOS speech for state transitions. Speak agent and session names, never terminal content. Keep the existing music and caffeinate controls.

## Alternatives

### Respond to every waiting state

Rejected because questions and arbitrary agent menus require different input. A generic approval could submit unrelated text or select a persistent permission.

### Agent-native request identifiers

An agent API with request IDs could reject a response atomically. Termi currently hosts arbitrary CLI processes and does not own those request APIs. This remains the stronger future approach.

### Global shortcuts and hosted speech

Neither is required for the initial scope. Local shortcuts avoid intercepting another application's input. Local speech avoids transmitting session metadata to a service.

## Consequences

- One board covers agents inside Termi, including panes outside the active screen.
- Unsupported CLI layouts remain terminal-only. Long prompts or unrecognised footer text can disable board responses.
- PTY screen validation cannot eliminate the race between checking a screen and the agent consuming keys. A rapidly replaced, identical-looking request may be indistinguishable without agent-native request IDs.
- Snapshot sampling is limited to four times per second. Temporary files live in the companion's owner-only directory and are removed when it exits.
- Spoken updates describe state changes, not semantic summaries of the agent's work.

## Evidence

- [Agent-state detection](../../src/agent.rs)
- [PTY response boundary](../../src/companion.rs)
- [Prompt and speech checks](../../companion/sessions.test.ts)
- [Native board smoke test](../../companion/smoke.ts)
- Installed CLI strings were inspected for the supported permission wording. Native fixtures verify the board; they do not prove compatibility with every live CLI release.

## Linked specs

- None.
