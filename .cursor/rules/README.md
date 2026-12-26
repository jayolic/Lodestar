# Project rules

No custom Grok Build rules are enabled here on purpose — always-on rules are
sent on every Agent request and use part of your weekly pool.

Lodestar only uses:

- `.cursorignore` / `.cursorindexingignore` (what the agent should not read)
- `AGENTS.md` (short Next.js block from `next dev`; do not add long rules here)

Add a `.mdc` file only when you need file-scoped guidance (`alwaysApply: false`).