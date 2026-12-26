# Project rules

`agent-workspace.mdc` is **always on** on purpose: it stops Agent from treating packaged `Downloads\Lodestar` as the repo (that folder burns usage).

Other guidance stays in `.cursorignore`, `.cursorindexingignore`, and the short `AGENTS.md` block.

Add more `.mdc` files only with `alwaysApply: false` unless you have a strong reason.
