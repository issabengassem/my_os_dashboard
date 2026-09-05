---
name: check-env
description: Verify the dashboard's required environment (ports, keys, folders) and report what is missing.
---

# /check-env

Audit the local dashboard environment and report status per item as `OK` / `MISSING` / `WARN`:

1. `server.js` listens on `PORT` (default 3000) — is the port reachable on localhost?
2. `.env` exists next to `server.js` and defines `N8N_BASE_URL` and `N8N_API_KEY` (values redacted — never print secrets).
3. `SKILLS_DIR` folders exist: project `./skills` and `~/.claude/skills`.
4. `runs.log` exists and is under 1MB (rotation threshold).
5. `node --version` is v18+.

End with one line: `ENV HEALTHY` or `ENV NEEDS ATTENTION: <items>`.
