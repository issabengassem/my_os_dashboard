# Hermes Dashboard — Claude Code OS

Personal control center for the **Hermes agent running on a VPS** (`hermes@104.248.37.168` via SSH).
Chat, resume sessions, browse transcripts, memory, cron jobs, and spend — no mock data: every number comes from `runs.log` or the VPS live.

## Requirements

- Node.js 18+, Windows PowerShell 5.1+
- OpenSSH client + key at `%USERPROFILE%\.ssh\hermes_ed25519` (passwordless)
- Local `claude` CLI (optional — only for the Skills tab; falls back to mock)

## Start / stop

```powershell
npm install
powershell -ExecutionPolicy Bypass -File .\start-hidden.ps1  # hidden, skips if :3000 busy
powershell -ExecutionPolicy Bypass -File .\stop.ps1           # stops via server.pid
```

Open http://localhost:3000 (binds **127.0.0.1 only**).

**Autostart:** `setup-startup.ps1` drops a `HermesDashboard.lnk` into the Windows Startup
folder (no admin needed — already installed). `setup-task.ps1` registers a logon
Scheduled Task instead, but requires an elevated shell.

## API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/status` | local health |
| GET | `/api/config` | public client config (token required? bind, host) |
| GET | `/api/stats?range=1\|7\|28` | real totals from `runs.log` + 28 daily buckets |
| GET | `/api/chats` | real VPS session list (60s cache) |
| GET | `/api/chats/:id` | real transcript via `sessions export` (5-min cache) |
| POST | `/api/hermes` | chat: `{message, model, provider, resume, skill, effort}` → `hermes chat -q --cli -Q` over SSH |
| GET | `/api/hermes/status` | `hermes serve --status` via SSH (circuit-broken) |
| GET | `/api/memory[?fresh=1]` | provider + `MEMORY.md`/`USER.md` + categories (5-min cache) |
| POST | `/api/memory/update` | safe edit: `{file: "MEMORY.md"\|"USER.md", content}` ≤100KB, VPS `.bak` backup |
| GET | `/api/cron[?fresh=1]` | scheduler status + jobs + runs, read-only (2-min cache) |
| POST | `/api/cron/trigger` | manual dispatch `{jobName}`: detached run, 409 cooldown, `manual_cron` log |
| GET | `/api/cron/log/:jobId` | last 200 lines of a manual run log + running state |
| GET | `/api/costs` | ledger: runs.log counts + per-session VPS token/cost + OpenRouter public prices |
| GET | `/api/skills` | merged skill index from `./skills` + `~/.claude/skills` |
| POST | `/api/run-agent` | local `claude -p "/skill"` run (mock fallback) |
| GET | `/api/logs` | last 200 `runs.log` lines |
| GET | `/api/n8n/workflows[?fresh=1]` | n8n workflows: id, name, active, tags (60s cache) |
| GET | `/api/n8n/executions[?fresh=1&limit=15]` | recent n8n executions + status (60s cache) |
| POST | `/api/n8n/trigger/:id` | invoke workflow's active production webhook `{payload?}`; `n8n_manual_trigger` log |
| POST | `/api/n8n/toggle/:id` | activate/deactivate workflow `{active?}` (omit = flip); invalidates cache, `n8n_toggle` log |
| WS | `/ws/terminal` | live VPS pty shell (localhost-only, `?token=` when `DASH_TOKEN` set; `web_terminal` log) |

## Environment variables

| Var | Default | Purpose |
|---|---|---|
| `PORT` | `3000` | listen port |
| `BIND_HOST` | `127.0.0.1` | never expose to LAN without a token |
| `DASH_TOKEN` | _(empty)_ | when set, every `/api/*` needs header `x-dash-token` (UI prompts once, stores in `localStorage`) |
| `HERMES_HOST` / `HERMES_USER` / `HERMES_KEY` | `104.248.37.168` / `hermes` / `~/.ssh/hermes_ed25519` | VPS SSH target |
| `N8N_BASE_URL` / `N8N_API_KEY` | `https://n8n.reservecut.me` / _(empty)_ | n8n instance + API key (local `.env` wins, `process.env` fallback; `.env` is git-ignored) |
| `SKILLS_DIR` | _(unset)_ | when set, replaces both skill folders outright; otherwise `./skills` + `~/.claude/skills` merge |

## Local Second Brain memory

The Second Brain sync builds a private snapshot in `data/second-brain/` from the existing AI OS categories plus BENGASSEM-EA context, decision history, project READMEs, skill observations, and AI Build Lab brand notes. Source repositories and the canonical Wiki stay read-only. Credentials, hidden folders, application code, and build output are excluded from the EA import. The generated snapshot is git-ignored.

Set `AI_OS_DIR` to the AI OS folder and `EA_MEMORY_DIR` to the executive-assistant folder in `.env` if the defaults differ on your machine. The default EA folder is `C:\Bureau\BENGASSEM-EA`. The AI OS `apps/3d-brain` renderer and exported `buildGraph` function are required.

Open **Second Brain → Sync & Rebuild Brain** after restarting the server. Source checks compare content hashes recursively and report added, modified, and removed documents, including edits that preserve file timestamps. Sync refreshes the 3D graph, note viewer, search, and chat context together; failed builds preserve the previous snapshot. Missing source paths appear as warnings. Search also reads note bodies so later decision-log entries are discoverable. Dated source material remains dated evidence, not verified current business status.

## SSH & failover

- All VPS calls use `ssh -i KEY -o BatchMode=yes -o ConnectTimeout=15` via `execFile` argv
  (no shell → no quoting bugs on Windows; inputs charset-validated).
- **Busy guard:** one `/api/hermes` at a time; extras get `429 + Retry-After`.
- **Circuit breaker:** after 3 straight status failures, `/api/hermes/status` answers cached-offline
  for 5 min without touching SSH. Browser backs off 90s → 5min on failures.
- **Log rotation:** `runs.log` rotates at ~1MB (`runs.log.1` kept), appended async.
- Transport failures always surface as `502 { ok:false }` — never as fake chat text.

## Project structure

```
├── server.js            # express API + SSH layer
├── public/index.html    # dashboard (Tailwind CDN)
├── runs.log             # execution ledger (git-ignored, rotated)
├── start-hidden.ps1     # hidden start (writes server.pid)
├── stop.ps1             # stop via server.pid
├── setup-startup.ps1    # autostart, no admin
├── setup-task.ps1       # autostart via Scheduled Task (needs admin)
└── README.md
```

## VPS hardening

See the P3 report / run these on the VPS to stop fail2ban throttling the dashboard:
`MaxStartups` tuning in `/etc/ssh/sshd_config` + `ignoreip` in `/etc/fail2ban/jail.local`.
