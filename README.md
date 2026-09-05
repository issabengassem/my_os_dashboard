# Agentic OS Dashboard

Dark-mode control center to trigger local AI agent skills (via headless CLI) and track every run in an execution log.

## Requirements

- Node.js 18+

## Install

```bash
npm install
```

## Start

```bash
npm start
# or
node server.js
```

Then open http://localhost:3000 (or the port from `PORT` env var).

## How it works

- Click a skill card → pick a model + optional prompt override → **Run**.
- `POST /api/run-agent` executes:
  ```
  claude -p "/<skill>" --model <model>
  ```
- If the `claude` CLI is not installed, the server returns a graceful **mock** response instead of crashing.
- Every run (running / done / failed) is appended to `runs.log` with timestamp, skill, model, and status.
- `GET /api/logs` returns the log contents; the dashboard terminal panel polls it every 3s.

## API

| Method | Endpoint         | Body                                      |
|--------|------------------|-------------------------------------------|
| POST   | `/api/run-agent` | `{ "skill": "cleanup-workspace", "model": "claude-sonnet-5", "prompt": "optional override" }` |
| GET    | `/api/logs`      | —                                         |
| GET    | `/api/status`    | —                                         |

## Project structure

```
├── package.json
├── server.js
├── runs.log
├── README.md
└── public/
    └── index.html
```
