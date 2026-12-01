"""Read-only dashboard checks in a fresh Brave profile. No paid requests."""
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

from brave_audit_browser import navigate


BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000").rstrip("/")
BRAVE = os.environ.get("BRAVE_EXECUTABLE") or str(
    Path(os.environ.get("ProgramFiles", r"C:\Program Files")) /
    "BraveSoftware/Brave-Browser/Application/brave.exe"
)


def run():
    findings = {}
    errors = []
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=BRAVE)
        page = browser.new_page(viewport={"width": 893, "height": 577})
        page.route("**/api/**", lambda route: route.continue_()
                   if route.request.method in ("GET", "HEAD") else route.abort())
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(BASE, wait_until="domcontentloaded", timeout=60000)
        expect(page.locator("#costNote")).to_contain_text("completed VPS chats priced", timeout=25000)
        findings["spend"] = page.locator("#costNote").inner_text()
        if findings["spend"].startswith("0 of "):
            expect(page.locator("#costTotal")).to_have_text("Unavailable")
        navigate(page, "memory")
        for button_id, name in [("memTabMem", "MEMORY.md"), ("memTabUser", "USER.md")]:
            page.locator("#" + button_id).click()
            expect(page.locator("#memReadStatus")).to_contain_text("Read ", timeout=25000)
            with page.expect_response("**/api/memory?fresh=1", timeout=25000) as check:
                page.locator('#view-memory button[onclick*="spinBtn"]').click()
            doc = check.value.json()["documents"][name]
            assert doc["state"] == "ready", name
            expect(page.locator("#memReadStatus")).to_contain_text("Read ")
            assert page.locator("#memFull").text_content() == doc["content"]
            findings[name] = {"bytes": doc["bytes"], "displayed": True}

        navigate(page, "cron")
        expect(page.locator("#cronSched")).to_contain_text("Last checked:", timeout=45000)
        expect(page.locator("#cronJobs")).to_contain_text("Every 72h", timeout=45000)
        findings["cron"] = []
        for job in ("AI Build Lab quality publisher", "Forsa Zone broadcaster"):
            page.locator("#cronJobs .card").filter(has_text=job).get_by_role("button", name="View Log").click()
            expect(page.locator("#logTitle")).to_contain_text("scheduler output", timeout=15000)
            assert len(page.locator("#cronLogPre").text_content()) > 100
            findings["cron"].append(page.locator("#logTitle").inner_text())
            page.evaluate("closeLogModal()")

        navigate(page, "websites")
        expect(page.locator("#wPreviewStatus")).to_contain_text("Preview loaded · Saved revision", timeout=15000)
        expect(page.get_by_role("button", name="Preview draft")).to_be_disabled()
        expect(page.locator("#wDraftAvailability")).to_contain_text("No unsaved draft")
        findings["website_saved"] = page.locator("#wPreviewStatus").inner_text()
        page.locator("#wSiteSelect").select_option("tuiglo-store")
        expect(page.locator("#wProdCountBadge")).to_have_text("10", timeout=15000)
        assert page.locator('#wProductCardsList [id^="prod-card-"]').count() == 10
        findings["tuiglo"] = "10 products and 10 cards"

        navigate(page, "design")
        page.get_by_role("button", name="Store Photo").click()
        page.wait_for_function("document.querySelector('#dRefPreviewImg').naturalWidth > 0")
        page.locator('button[onclick="switchDesignTab(\'library\')"]').first.click()
        expect(page.locator("#dLibGrid time").first).to_be_visible(timeout=15000)
        jobs = page.locator("#dLibGrid .card").evaluate_all("""cards => cards.map(card => ({
          time: card.querySelector('time')?.dateTime, label: card.querySelector('time + span')?.textContent
        }))""")
        assert len({(job["time"], job["label"]) for job in jobs}) > 1
        findings["library"] = f"{len(jobs)} existing cards with creation time and job label"

        navigate(page, "workflows")
        page.wait_for_function("Object.values(n8nLatestExecs).some(run => run.id)", timeout=25000)
        selected = page.evaluate("Object.entries(n8nLatestExecs).map(([workflowId, run]) => [workflowId, String(run.id)])")
        for workflow_id, execution_id in selected:
            button = page.locator(f'#wfGrid button[data-wf-action="redacted"][data-wf-id="{workflow_id}"]')
            if button.count() != 1:
                continue
            card = button.locator("xpath=ancestor::div[contains(@class, 'card')][1]")
            card.get_by_role("button", name="Last execution").click()
            expect(page.locator("#payloadPre")).to_contain_text("Execution " + execution_id)
            page.evaluate("closePayloadModal()")
            with page.expect_response(f"**/api/n8n/executions/{execution_id}/payload", timeout=20000) as payload:
                button.click()
            expect(page.locator("#payloadTitle")).to_contain_text("execution " + execution_id)
            if payload.value.ok and payload.value.json().get("state") == "available":
                expect(page.locator("#payloadPre")).to_contain_text("Retained node output")
                expect(page.locator("#payloadPre")).to_contain_text("[redacted]")
                findings["workflow_payload"] = f"Existing execution {execution_id} · masked retained output"
                page.evaluate("closePayloadModal()")
                break
            page.evaluate("closePayloadModal()")
        assert "workflow_payload" in findings

        page.set_viewport_size({"width": 390, "height": 844})
        navigate(page, "brain")
        expect(page.locator("#menuBtn")).to_have_attribute("aria-expanded", "false")
        page.locator("#brainSearchInput").fill("Tuiglo")
        page.locator("#brainSearchInput").press("Enter")
        expect(page.locator("#brainSearchResults h4").first).to_be_visible(timeout=15000)
        assert page.locator(".brain-search-summary").evaluate_all(
            r"els => els.length > 0 && els.every(el => el.scrollWidth <= el.clientWidth + 1 && /Source · \S/.test(el.parentElement.textContent))"
        )
        assert page.locator("#app-main").evaluate("el => el.scrollWidth <= el.clientWidth")
        findings["brain_search"] = "Tuiglo results wrap and name sources at 390×844"
        page.get_by_role("button", name="JARVIS CITY RADAR").click()
        expect(page.locator("#jarvisCityHeading")).to_be_focused()
        expect(page.locator("#jCityTotal")).not_to_have_text("0", timeout=15000)
        for name in ("active", "cooling", "quiet"):
            if page.locator("#jCity" + name.capitalize()).inner_text() == "0":
                page.locator(f'.jcity-filter[data-filter="{name}"]').click()
                expect(page.locator("#jarvisCityCanvas")).to_have_attribute("aria-label", "No towers match this filter.")
                expect(page.locator("#jarvisCityInspector")).to_contain_text("No towers match this filter.")
                expect(page.locator("#jarvisCityInspector")).not_to_contain_text("sync")
                findings["radar"] = f"{name} filter shows the same empty state in graph and inspector"
                break
        page.set_viewport_size({"width": 893, "height": 577})
        navigate(page, "terminal")
        expect(page.locator("#termState")).to_have_text("Shell ready", timeout=12000)
        page.evaluate("termQuick('Write-Output AUDIT_PTY_OK\\r')")
        page.wait_for_function("""() => {
          const buffer = termSessions.local.obj.buffer.active;
          return Array.from({length: buffer.length}, (_, i) =>
            buffer.getLine(i)?.translateToString().trim()).includes('AUDIT_PTY_OK');
        }""")
        findings["terminal"] = "First visit reached Shell ready and accepted harmless PowerShell input"
        assert not errors, errors
        browser.close()
    print(json.dumps({**findings, "page_errors": errors}, ensure_ascii=True))


if __name__ == "__main__":
    run()
