# GEMINI.md

This file provides guidance to Gemini CLI and Gemini-based coding agents when working with **Confluence Publisher**.

Use `AGENTS.md` as the canonical project and ServiceNow AIUX guidance. It contains the cross-agent rules, recommended skills, project conventions, and common commands for this application.

The ServiceNow agent packs are declared in `package.json`, under `devDependencies` or `dependencies`. A `postinstall` script copies the skills of every `@servicenow/agent-pack-*` package that `package.json` declares, from `node_modules/@servicenow/agent-pack-*` into `.claude/skills`, then symlinks `.claude/skills` into `.agents/skills` so any agent can read them, automatically on `pnpm install`. Run `pnpm agent:skills` to force a re-copy.
