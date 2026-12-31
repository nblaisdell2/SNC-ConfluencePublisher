# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with **Confluence Publisher**.

Use `AGENTS.md` as the canonical project and ServiceNow AIUX guidance. It contains the cross-agent rules, recommended skills, project conventions, and common commands for this application.

The ServiceNow agent packs are declared in `package.json`, under `devDependencies` or `dependencies`. A `postinstall` script copies the skills of every `@servicenow/agent-pack-*` package that `package.json` declares, from `node_modules/@servicenow/agent-pack-*` into `.claude/skills`, then symlinks `.claude/skills` into `.agents/skills` so any agent can read them, automatically on `pnpm install`. Run `pnpm agent:skills` to force a re-copy.

## Skills

| Skill | When to invoke |
| ----- | -------------- |
| `aiux:aiux-build` | **All app work** — pages, routes, layouts, widgets, server scripts, `AIUXElement` patterns, loaders, and deploy pipeline |
| `ui-discovery` | **Before any UI code** — checks reusable packaged platform components |
| `accessibility:accessibility` | Any interactive element, keyboard handling, or ARIA |
| `aiux:internationalization` | Any user-visible string |
| `aiux:localization` | Locale-specific formatting or RTL |
| `horizon-design-knowledge:motion` | Any animation or transition |
