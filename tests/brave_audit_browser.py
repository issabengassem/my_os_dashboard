"""Safe Chromium regression for the Brave audit. Mutating requests are intercepted."""
import json
import os
import sys
from urllib.parse import urlparse

from playwright.sync_api import expect, sync_playwright


BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000").rstrip("/")
JOB = "993e0529e70e"
EXECUTION = "67fb800febc44518a795e14b7b2333dd"


def navigate(page, view):
    menu = page.locator("#menuBtn")
    if menu.is_visible():
        menu.click()
    page.locator(f'#sidebar [data-view="{view}"]').click()
    expect(page.locator(f"#view-{view}")).to_be_visible()


def pinned(page, scroll_id, control_id):
    before = page.evaluate("""ids => ids.map(id => {
        const r = document.getElementById(id).getBoundingClientRect();
        return [r.y, r.bottom];
    })""", ["topbar", "sidebar", control_id])
    assert before[2][0] >= before[0][1] - 1, before
    assert before[2][1] <= page.viewport_size["height"] + 1, before
    pane = page.locator("#" + scroll_id)
    pane.evaluate("""el => {
        if (el.scrollHeight - el.clientHeight <= 400) {
            const filler = document.createElement('div');
            filler.style.cssText = 'height: 1200px; flex-shrink:0';
            el.append(filler);
        }
        el.scrollTop = 150;
    }""")
    assert pane.evaluate("el => el.scrollTop > 0"), scroll_id
    after = page.evaluate("""ids => ids.map(id => {
        const r = document.getElementById(id).getBoundingClientRect();
        return [r.y, r.bottom];
    })""", ["topbar", "sidebar", control_id])
    assert all(abs(a - b) < 2 for x, y in zip(before, after) for a, b in zip(x, y)), (before, after)
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")


def run():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=os.environ.get("BRAVE_EXECUTABLE"))
        page = browser.new_page(viewport={"width": 893, "height": 577})
        errors, connections = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        state = {"history": "ready", "log": "available", "chatCount": 0,
                 "memory": "ready", "preview_fails": False, "payload": "available", "city": "current"}

        def fixture(route):
            request = route.request
            url = urlparse(request.url)
            path = url.path
            if path == "/api/cron":
                history = state["history"]
                return route.fulfill(json={
                    "ok": True, "checkedAt": 1795551765000, "historyCheckedAt": 1795551765000,
                    "historyState": history, "scheduler": {"running": True},
                    "jobs": [{"id": JOB, "name": "Forsa Zone broadcaster (8h)", "schedule": "every 4320m", "state": "active"}],
                    "runs": [] if history in ("empty", "error") else [
                        {"id": EXECUTION, "job": JOB, "at": "2026-11-24T20:22:13Z", "status": "completed"}
                    ],
                })
            if path.startswith("/api/cron/log/"):
                if state["log"] == "available":
                    assert url.query == "execution=" + EXECUTION
                    return route.fulfill(json={"ok": True, "execution": {"id": EXECUTION, "status": "completed"},
                                               "completed": True, "log": "Fixture scheduled output", "source": "scheduler output"})
                code = 404 if state["log"] == "missing" else 502
                return route.fulfill(status=code, json={"ok": False, "error": "No retained output for this execution."})
            if path == "/api/hermes/status":
                return route.fulfill(json={"ok": True, "state": "offline", "checkedAt": 1795551765000,
                                           "lastSuccessAt": 1795541765000, "detail": "SSH check timed out. Check VPS and retry."})
            if path == "/api/chat/stream":
                state["chatCount"] += 1
                if state["chatCount"] == 1:
                    body = 'event: status\ndata: {"stage":"fallback"}\n\nevent: done\ndata: {"ok":true,"via":"deepseek-api","fallback":true,"output":"Fixture reply"}\n\n'
                elif state["chatCount"] == 2:
                    body = 'event: token\ndata: {"text":"Partial fixture reply"}\n\nevent: error\ndata: {"error":"Reply timed out."}\n\n'
                else:
                    body = 'event: error\ndata: {"error":"Reply timed out. Try again."}\n\n'
                return route.fulfill(content_type="text/event-stream", body=body)
            if path == "/api/jarvis/city":
                has_towers = state["city"] == "current"
                return route.fulfill(json={"ok": True, "summary": {"total": int(has_towers), "activeCount": 0}, "drafts": [],
                                           "indexState": state["city"], "towers": [{"id":"test","title":"Fixture City Tower",
                                           "status":"quiet","ageDays":50,"sourceLabel":"Test","degree":1}] if has_towers else []})
            if path == "/api/memory":
                read_at = 1795551765000
                last_good = {"state": "ready", "content": "Verified fixture memory", "bytes": 23, "revision": "a" * 64, "readAt": read_at}
                documents = {"MEMORY.md": last_good, "USER.md": {"state": "empty", "content": "", "bytes": 0,
                             "revision": "b" * 64, "readAt": read_at}}
                if state["memory"] == "failure":
                    documents = {"MEMORY.md": {"state": "stale", "content": last_good["content"], "readAt": read_at,
                                 "detail": "VPS fixture timed out."},
                                 "USER.md": {"state": "error", "detail": "Permission denied. Check the VPS file."}}
                if state["memory"] == "missing":
                    documents["USER.md"] = {"state": "missing"}
                return route.fulfill(json={"ok": True, "documents": documents, "sections": [], "provider": "Fixture"})
            if path == "/api/second-brain/search":
                return route.fulfill(json={"ok": True, "results": [
                    {"sourceLabel": "Business Wiki", "title": "Fixture note", "summary": "LongSegment" * 80}
                ]})
            if path == "/api/skills/fixture/content":
                return route.fulfill(json={"ok": True, "content": "## Fixture heading\n\n**Formatted docs**"})
            if path == "/api/n8n/workflows":
                return route.fulfill(json={"ok": True, "workflows": [
                    {"id": f"fixture-{number}", "name": f"Fixture workflow {number}", "active": True}
                    for number in range(24)
                ]})
            if path == "/api/n8n/executions":
                return route.fulfill(json={"ok": True, "executions": [
                    {"id": "17", "workflowId": "fixture-0", "status": "success", "startedAt": "2026-11-20T11:00:00Z"},
                    {"id": "18", "workflowId": "fixture-0", "status": "error", "startedAt": "2026-11-23T11:00:00Z"},
                ]})
            if path == "/api/n8n/executions/18/payload":
                if state["payload"] == "unavailable":
                    return route.fulfill(json={"ok": True, "id": "18", "state": "unavailable", "reason": "n8n retained no node output."})
                return route.fulfill(json={"ok": True, "id": "18", "state": "available", "payload": {
                    "itemCount": 1, "output": [{"node": 1, "json": {"token": "[redacted]"}}]
                }})
            if path.endswith("/preview-draft") and request.method == "POST":
                if state["preview_fails"]:
                    return route.fulfill(status=502, json={"ok": False, "error": "Preview render failed in fixture."})
                return route.continue_()
            if request.method not in ("GET", "HEAD"):
                return route.fulfill(status=403, json={"ok": False, "error": "Write blocked by browser test fixture."})
            return route.continue_()

        def terminal(socket):
            connections.append(socket)
            if len(connections) >= 2:
                socket.send(b"PowerShell fixture\r\nPS C:\\Dashboard> ")
                socket.on_message(lambda message: socket.send(b"\r\ncommand received\r\nPS C:\\Dashboard> ")
                                  if '"t":"in"' in str(message) else None)

        page.route("**/api/**", fixture)
        page.route_web_socket("**/ws/terminal?**", terminal)
        page.goto(BASE, wait_until="domcontentloaded", timeout=60000)
        expect(page.locator("#connMs")).to_contain_text("Last successful check")
        expect(page.locator("#vpsPill")).to_have_attribute("data-state", "offline")
        page.locator('button[onclick*="loadStats(true)"]').click()
        expect(page.locator("#homeRefreshState")).to_contain_text("Updated")
        navigate(page, "chats")
        expect(page.locator("#chatRouteStatus")).to_contain_text("Hermes: Service unavailable")
        page.locator("#chatInput").fill("Fixture question")
        page.locator("#sendBtn").click()
        expect(page.locator("#chatMessages")).to_contain_text("Fallback via DeepSeek Direct")
        page.locator("#chatInput").fill("Fixture interruption")
        page.locator("#sendBtn").click()
        expect(page.locator("#chatMessages")).to_contain_text("Reply interrupted · Reply timed out.")
        expect(page.locator("#chatMessages")).to_contain_text("Partial fixture reply")
        page.locator("#chatInput").fill("Fixture timeout before any reply")
        page.locator("#sendBtn").click()
        expect(page.locator("#chatMessages")).to_contain_text("Reply failed · Reply timed out.")

        navigate(page, "cron")
        expect(page.locator("#cronSched")).to_contain_text("Last checked:")
        expect(page.locator("#cronJobs")).to_contain_text("72h")
        expect(page.locator("#cronJobs")).not_to_contain_text("(8h)")
        page.locator("#cronRuns").get_by_role("button", name="View Log").click()
        expect(page.locator("#cronLogPre")).to_contain_text("Fixture scheduled output")
        page.evaluate("closeLogModal()")
        for mode, label in [("missing", "No retained output"), ("error", "Could not retrieve")]:
            state["log"] = mode
            page.locator("#cronRuns").get_by_role("button", name="View Log").click()
            expect(page.locator("#cronLogPre")).to_contain_text(label)
            page.evaluate("closeLogModal()")
        for mode, label in [("stale", "stale"), ("empty", "No recorded runs"), ("error", "could not be loaded")]:
            state["history"] = mode
            page.evaluate("loadCron(true)")
            expect(page.locator("#cronHistoryState")).to_contain_text(label)

        navigate(page, "websites")
        expect(page.locator("#wPreviewStatus")).to_contain_text("Preview loaded · Saved revision", timeout=15000)
        expect(page.get_by_role("button", name="Preview draft")).to_be_disabled()
        expect(page.locator("#wDraftAvailability")).to_contain_text("No unsaved draft")
        page.get_by_role("button", name="Products").click()
        expect(page.locator("#wProductCardsList")).to_contain_text("no linked product catalog")
        page.locator("#wSiteSelect").select_option("tuiglo-store")
        expect(page.locator("#wProdCountBadge")).to_have_text("10")
        assert page.locator('#wProductCardsList [id^="prod-card-"]').count() == 10
        page.locator("#wSiteSelect").select_option("issa-ai")
        page.wait_for_function("activeSiteId === 'issa-ai'", timeout=15000)
        expect(page.locator("#wPreviewStatus")).to_contain_text("Preview loaded · Saved revision", timeout=15000)
        saved_headline = page.frame_locator("#wPreviewIframe").locator('[data-key="hero.line1"]').first.text_content()
        page.evaluate("switchCopySubTab('text'); onCopyInput('hero.line1', 'Audit fixture draft text')")
        expect(page.locator("#wPreviewStatus")).to_contain_text("select Preview draft")
        state["preview_fails"] = True
        page.get_by_role("button", name="Preview draft").click()
        expect(page.locator("#wPreviewStatus")).to_contain_text("Draft preview failed")
        state["preview_fails"] = False
        page.get_by_role("button", name="Retry preview").click()
        expect(page.locator("#wPreviewStatus")).to_contain_text("Preview loaded · Unsaved draft")
        expect(page.frame_locator("#wPreviewIframe").locator('[data-key="hero.line1"]').first).to_have_text("Audit fixture draft text")
        page.get_by_role("button", name="View saved").click()
        expect(page.locator("#wPreviewStatus")).to_contain_text("Preview loaded · Saved revision")
        expect(page.frame_locator("#wPreviewIframe").locator('[data-key="hero.line1"]').first).to_have_text(saved_headline)
        page.get_by_role("button", name="Preview draft").click()
        expect(page.locator("#wPreviewStatus")).to_contain_text("Preview loaded · Unsaved draft")
        expect(page.frame_locator("#wPreviewIframe").locator('[data-key="hero.line1"]').first).to_have_text("Audit fixture draft text")

        navigate(page, "design")
        page.locator('button[onclick="attachTuigloProductRef()"]').click()
        expect(page.locator("#dRefPreviewStrip")).to_be_visible()
        page.wait_for_function("document.getElementById('dRefPreviewImg').naturalWidth > 0")
        page.evaluate("""() => {
          switchDesignTab('library');
        }""")
        expect(page.locator("#dLibGrid time").first).to_be_visible(timeout=15000)
        page.evaluate("""renderMediaLibrary([
          {id:'test-job-1', type:'image', model:'fixture', provider:'Fixture', createdAt:'2026-11-27T00:00:01Z'},
          {id:'test-job-2', type:'image', model:'fixture', provider:'Fixture', createdAt:'2026-11-27T00:00:02Z'}
        ])""")
        expect(page.locator("#dLibGrid .media-preview-missing")).to_have_count(2)
        expect(page.locator("#dLibGrid")).to_contain_text("Job · test-job-1")
        expect(page.locator("#dLibGrid")).to_contain_text("Job · test-job-2")

        navigate(page, "brain")
        page.locator("#brainSearchInput").fill("fixture")
        page.locator("#brainSearchInput").press("Enter")
        expect(page.locator("#brainSearchResults")).to_contain_text("Source · Business Wiki")
        assert page.locator(".brain-search-summary").evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        page.get_by_role("button", name="JARVIS CITY RADAR").click()
        expect(page.locator("#jarvisCityHeading")).to_be_focused()
        expect(page.locator("#jarvisCityInspector")).to_contain_text("Fixture City Tower")
        page.locator('.jcity-filter[data-filter="active"]').click()
        expect(page.locator("#jarvisCityInspector")).to_contain_text("No towers match")
        expect(page.locator("#jarvisCityInspector")).not_to_contain_text("Fixture City Tower")
        expect(page.locator("#jarvisCityCanvas")).to_have_attribute("aria-label", "No towers match this filter.")
        expect(page.locator("#jarvisCityInspector")).not_to_contain_text("sync")
        state["city"] = "missing"
        page.evaluate("loadJarvisCity()")
        expect(page.locator("#jarvisCityCanvas")).to_have_attribute("aria-label", "Second Brain index is missing.")
        expect(page.locator("#jarvisCityInspector")).to_contain_text("Open Second Brain to sync")

        navigate(page, "skills")
        page.locator('button[onclick*="loadSkills(true)"]').click()
        expect(page.locator("#skillsRefreshState")).to_contain_text("Updated")
        page.evaluate("viewSkillDocs('fixture')")
        expect(page.locator("#skillDocsBody").get_by_role("heading", name="Fixture heading")).to_be_visible()
        expect(page.locator("#skillDocsBody strong")).to_have_text("Formatted docs")
        page.evaluate("closeSkillDocs()")
        navigate(page, "memory")
        expect(page.get_by_role("button", name="USER.md", exact=True)).to_be_in_viewport()
        expect(page.locator("#memFull")).to_contain_text("Verified fixture memory")
        page.locator("#memTabUser").click()
        expect(page.locator("#memFull")).to_have_text("This file is empty.")
        expect(page.locator("#memEditBtn")).to_be_enabled()
        state["memory"] = "missing"
        page.locator('#view-memory button[onclick*="spinBtn"]').click()
        expect(page.locator("#memReadStatus")).to_contain_text("missing on the Hermes VPS")
        expect(page.locator("#memEditBtn")).to_be_disabled()
        state["memory"] = "failure"
        page.locator("#memRetry").click()
        expect(page.locator("#memReadStatus")).to_contain_text("Permission denied")
        expect(page.locator("#memEditBtn")).to_be_disabled()
        page.locator("#memTabMem").click()
        expect(page.locator("#memReadStatus")).to_contain_text("Stale copy")
        expect(page.locator("#memFull")).to_have_text("Verified fixture memory")
        expect(page.locator("#memEditBtn")).to_be_disabled()

        navigate(page, "workflows")
        expect(page.locator("#wfRateWindow")).to_contain_text("1 error / 2 finished")
        expect(page.locator("#wfRateWindow")).to_contain_text("latest 2")
        workflow = page.locator("#wfGrid .card").filter(has=page.get_by_text("Fixture workflow 0", exact=True))
        workflow.get_by_role("button", name="Redacted payload").click()
        expect(page.locator("#payloadTitle")).to_contain_text("execution 18")
        expect(page.locator("#payloadPre")).to_contain_text("[redacted]")
        page.evaluate("closePayloadModal()")
        state["payload"] = "unavailable"
        workflow.get_by_role("button", name="Redacted payload").click()
        expect(page.locator("#payloadPre")).to_contain_text("Payload unavailable")
        page.evaluate("closePayloadModal()")
        workflow.get_by_role("button", name="Last execution").click()
        expect(page.locator("#payloadPre")).to_contain_text("Execution 18")
        page.evaluate("closePayloadModal()")
        page.locator("#app-main").evaluate("el => { el.scrollTop = el.scrollHeight; }")
        expect(page.locator("#wfSortSelect")).to_be_in_viewport()

        for width, height in [(893, 577), (1440, 900)]:
            page.set_viewport_size({"width": width, "height": height})
            expect(page.locator("#menuBtn")).to_be_hidden()
            navigate(page, "jarvis")
            pinned(page, "jarvisScroll", "jarvisPromptInput")
            navigate(page, "websites")
            page.locator('#wMainTabs [data-wtab="ai"]').click()
            pinned(page, "wAiChatList", "wAiInput")
            navigate(page, "chats")
            pinned(page, "conv", "chatInput")
            expect(page.locator("#chatJumpLatest")).to_be_visible()
            page.locator("#chatJumpLatest").click()
            expect(page.locator("#chatJumpLatest")).to_be_hidden()

        page.set_viewport_size({"width": 893, "height": 577})
        navigate(page, "terminal")
        expect(page.locator("#termState")).to_contain_text("waiting for shell")
        expect(page.locator("#termState")).to_have_text("Shell startup failed", timeout=12500)
        expect(page.locator(".terminal-startup-error")).to_contain_text("Select Reconnect")
        page.get_by_role("button", name="RECONNECT").click()
        expect(page.locator("#termState")).to_have_text("Shell ready")
        assert page.locator("#terminalViewport").bounding_box()["height"] > 120
        assert page.locator("#terminalViewport").bounding_box()["y"] + page.locator("#terminalViewport").bounding_box()["height"] <= 577
        page.evaluate("termQuick('fixture\\r')")
        page.wait_for_function("""() => {
            const b = termSessions.local.obj.buffer.active;
            return Array.from({length:b.length}, (_,i) => b.getLine(i)?.translateToString()).some(x=>x?.includes('command received'));
        }""")
        page.set_viewport_size({"width": 390, "height": 844})
        expect(page.locator("#menuBtn")).to_be_visible()
        navigate(page, "activity")
        expect(page.locator("#activityOlder")).to_be_in_viewport()
        expect(page.locator("#menuBtn")).to_have_attribute("aria-expanded", "false")
        assert not errors, errors
        print(json.dumps({"tested": ["shared health and replies", "Cron history and logs", "catalog and photo",
                                      "pinned composers at 893×577 and 1440×900", "preview revision and retained draft",
                                      "Terminal pending, timeout, reconnect and input", "workflow sample and sticky sort",
                                      "radar, snippets, Docs, Memory file states, Design job IDs and refresh feedback"],
                          "page_errors": errors}, ensure_ascii=True))
        browser.close()


if __name__ == "__main__":
    run()
