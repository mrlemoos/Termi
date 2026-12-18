# Context map

Read this map, then relevant domain context only. Follow ancestor AGENTS.md instructions. Do not recursively load every link.

| Scope | Context | Language | Decisions |
|---|---|---|---|
| Repository | This file | [Domain language](docs/Language.md) | [ADRs](docs/adr/README.md) |

Add one row per business domain when needed, pointing to its local context.md. Domain files own purpose, boundaries, contracts, test commands and links to active specs. Technical packages link to owning domain; they do not duplicate its definitions. Shared contracts have one owner.

Small repo: describe purpose, boundaries and validation here. Split only when independent domains need separate loading.

## Active changes

- [Stacked tab columns](docs/specs/stacked-tab-columns.md)

Completed changes retain durable rationale through ADRs. No automatic deletion.

Companion session presentation and terminal-input limits: [ADR 0003](docs/adr/0003-glass-session-panel.md). Earlier rationale remains in [ADR 0002](docs/adr/0002-companion-session-actions.md).

Terminal board: [spec](docs/specs/terminal-board.md) and [shared session identity decision](docs/adr/0004-shared-terminal-sessions.md).

Tree files open in nvim when installed: [ADR 0005](docs/adr/0005-open-tree-files-in-nvim.md).
