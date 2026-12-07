# 0003. Present agent sessions in a native glass companion

Status: accepted
Date: 2026-12-07
Deciders: Leo for Liquid Glass and removal of the terminal preview; Codex for implementation
Supersedes: [ADR 0002](0002-companion-session-actions.md)

## Context

The first session panel copied terminal styling and displayed the full terminal screen. Live review showed that this produced a large, visually flat panel. Leo explicitly requested native Liquid Glass and a focused interface instead of a terminal preview. This instruction overrides the repository's terminal-only appearance rule for this companion panel.

The earlier ADR's response checks remain necessary. Changing presentation must not allow an approval when the command or foreground process has changed. A scoped review of structured command extraction was recommended before release. No delegation was authorised or performed.

## Decision

Use an AppKit Liquid Glass surface, SF typography, compact session cards and a focused permission card. Older macOS versions use an NSVisualEffectView fallback. Reduce Transparency supplies an opaque surface; Increase Contrast strengthens separation. Keep interruptible entrance and exit motion with a static Reduce Motion alternative.

Show the complete extracted command, without a terminal transcript or CLI option menu. Numbered one-off permission recognition remains conservative. If the command cannot be extracted from an explicit supported prompt, offer Open in Termi instead of approval. Preserve command line breaks and provide a scrollable, selectable command field.

Retain the previous response contract: Rust owns the live PTY; TypeScript recognises prompts and presents choices. Bind each response to the pane, per-session revision, foreground process group, command and exact live screen. Consume actions once. Reject stale, duplicate, scrolled or changed requests. Require another explicit selection when a reviewed request changes. Shortcuts belong to the focused panel.

Keep opt-in local speech and the existing music and caffeinate controls. The session board covers only agents inside Termi.

## Alternatives

### Keep the full terminal preview

Rejected during live review. It duplicates the terminal and obscures the actual decision. The earlier ADR remains historical evidence for why exact-screen review was initially chosen.

### Summarise the requested command with a language model

Not selected. A generated summary could omit consequential arguments or change meaning. The card displays extracted source text and leaves unsupported requests in the terminal.

### Agent-native permission APIs

Still preferable for atomic request-ID validation, but Termi currently hosts arbitrary CLI processes and does not own those request APIs.

## Consequences

- The companion intentionally uses native visual conventions while the terminal retains its own appearance.
- Some Claude and Codex prompt layouts remain unsupported. Uncertain extraction disables panel approvals.
- Screen checking cannot eliminate the race between validation and the CLI consuming keys. Identical-looking requests remain indistinguishable without agent-native request IDs.
- Speech remains a local state announcement, not a semantic summary of work.

## Evidence

- Live user review of the initial panel and explicit Liquid Glass request.
- [Command extraction checks](../../companion/sessions.test.ts)
- [Native glass panel](../../companion/board.ts)
- [Native interaction and recording fixture](../../companion/preview.ts)
- [Native smoke checks](../../companion/smoke.ts)

## Linked specs

- None.
