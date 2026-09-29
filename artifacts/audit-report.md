# Agentic OS Dashboard audit — 29 September 2026

## Result

The refreshed dashboard is running on `127.0.0.1:3000` and mirrors on `3001`. Its Website OS preview proxy is on `3003`; the real Tuiglo Next.js dev server is on `3002`. The final main-instance sweep opened all 11 views and reported **zero page/console errors, zero HTTP errors, and zero unresolved inline handlers**. Three canceled MP4 range requests occurred while switching tabs; they were browser navigation aborts, not server errors.

Evidence: [11-view browser result](audit-live/baseline.json), [Website OS screenshot](audit-live/02-websites.png), [Design Studio screenshot](audit-live/03-design.png), [Home screenshot](audit-live/01-home.png), [interaction result](regression/results.json), [API probe](api-probe.json).

## Repairs and checks

| Area | Finding and repair | Verification |
| --- | --- | --- |
| Global UI | Rebuilt dark visual treatment with local Tailwind CSS, Inter/JetBrains Mono assets, consistent panels/borders/focus states, responsive widths, and reduced-motion handling. Removed remote stylesheet/font/image dependencies from the dashboard. | Screenshots of all 11 tabs; 390px mobile width check; 559 controls inventoried across the views and inline handlers resolved. |
| Website OS | Replaced recursive iframe navigation with a separate-origin local Next.js proxy and hydration-aware click-to-edit bridge. Preview sits left of the assistant. Exposed the hero headline, CTA, email, and hero image controls supported by the live Tuiglo page; template-only fields are hidden in local mode. Copy and image changes update the preview immediately and persist as dashboard `previewOverrides` when saved. | Real Tuiglo iframe and tablet layout, click-to-edit, headline/CTA and image sync, sender-origin validation, version snapshot test. Authenticated iframe renders with an HTTP-only cookie; unauthenticated template preview returns 401. |
| Design Studio | Populated custom picker with 21 Kie image and 20 Kie video entries plus eight Higgsfield video entries; wired duration choices, attachments, provider submission/polling, progress/timer, media player, download and Website OS reuse. Invalid or unverified Kie contracts fail clearly before provider spend; failed jobs no longer show fabricated output. Reference uploads validate signature, MIME, size and path. | Picker selection for every Kie option and HF catalog; all five durations; store photo/upload thumbnails; mocked generation progress, double-click lock, output/reuse, failure; backend contract and media tests. |
| Operator chat | Preserved Hermes SSH transmission and OpenRouter fallback, model/key handling, escaped Markdown/code/timestamps. | Live Hermes VPS reply and live OpenRouter reply; isolated Hermes-unavailable fallback replied through OpenRouter; browser rendering/XSS check. |
| Terminal, Cron, workflows, memory | Confirmed xterm PTY/WebSocket; removed invented Cron/workflow success states and corrected workflow error-rate calculation. Actions now surface remote errors. | Real PTY command echo; browser memory cancel/save, Cron and workflow error handling/metrics with writes intercepted to avoid triggering real jobs. |
| Backend | Added body/schema checks to API routes, bounded/safe media uploads and downloads, JSON API 404 behavior, sanitized site preview HTML/CSS/asset URLs, accurate live-product handling and restorable website snapshots. | `node --check server.js`; six Node tests; 26 read-only routes returned 200 on the refreshed main instance. |

Run verification with `npm.cmd test`, `npm.cmd run test:browser`, `python tests/audit_dashboard.py`, and `python tests/api_probe.py`. Browser tests use Playwright; install the Python requirement from `tests/requirements.txt` if needed. The token-specific check is `python tests/token_preview.py` against a server started with `DASH_TOKEN` on port 3030.

## Scope limits

- Every catalog entry was selectable in the UI, but this audit did not purchase a generation on every model. Provider-account availability and pricing can change. Documented Kie inputs are checked before submission; entries without a verified contract show an error rather than pretending to succeed. Higgsfield availability also depends on the connected account.
- Cron/workflow trigger and toggle, memory writes, website publish, and paid design generation were exercised with intercepted requests or isolated fixtures. Real jobs, deployments, and charges were not initiated. Read-only live APIs and one Hermes/OpenRouter chat request were exercised.
- The live Tuiglo editor changes dashboard preview overrides and saved site data. It does not rewrite the separate Next.js source tree or deploy the storefront. The full template editor remains available in Editor mode. The Tuiglo dev server must remain running on port 3002 for the local iframe.
- A third-party Mixkit video URL returned 403 during inspection. The local template displays an explicit unavailable-video state instead of a broken player; replacing that licensed source would require a usable media file.

The repository had unrelated modified/untracked files when the audit resumed; they were left intact. No commit or deployment was made.
