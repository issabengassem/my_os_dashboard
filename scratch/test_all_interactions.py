import time
import json
from playwright.sync_api import sync_playwright

console_errors = []
console_warnings = []
page_errors = []

def run_interaction_tests():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})

        page.on('console', lambda msg: console_errors.append(msg.text) if msg.type == 'error' else (console_warnings.append(msg.text) if msg.type == 'warning' else None))
        page.on('pageerror', lambda exc: page_errors.append(str(exc)))

        print("Navigating to dashboard...", flush=True)
        page.goto("http://127.0.0.1:3000", wait_until="domcontentloaded")
        time.sleep(1.5)

        # 1. HOME TAB
        print("Testing Home Tab...", flush=True)
        page.evaluate("show('home')")
        time.sleep(0.3)

        # 2. WEBSITE OS TAB & Sub-tabs
        print("Testing Website OS Sub-tabs...", flush=True)
        page.evaluate("show('websites')")
        time.sleep(0.3)
        for sub in ['layout', 'copy', 'graphics', 'design', 'products', 'sites']:
            page.evaluate(f"switchWebsiteTab('{sub}')")
            time.sleep(0.15)

        # In copy sub-tabs
        page.evaluate("switchWebsiteTab('copy')")
        time.sleep(0.15)
        for csub in ['pagetext', 'products', 'slop', 'seo']:
            page.evaluate(f"switchCopySubTab('{csub}')")
            time.sleep(0.15)

        # 3. DESIGN STUDIO TAB & Sub-tabs
        print("Testing Design Studio Sub-tabs...", flush=True)
        page.evaluate("show('design')")
        time.sleep(0.3)
        for dtab in ['studio', 'library', 'insights']:
            page.evaluate(f"switchDesignTab('{dtab}')")
            time.sleep(0.15)

        # 4. SKILLS TAB
        print("Testing Skills Tab...", flush=True)
        page.evaluate("show('skills')")
        time.sleep(0.3)
        page.evaluate("filterSkills('all')")
        time.sleep(0.15)
        page.evaluate("filterSkills('custom')")
        time.sleep(0.15)

        # 5. MEMORY TAB
        print("Testing Memory Tab...", flush=True)
        page.evaluate("show('memory')")
        time.sleep(0.3)
        page.evaluate("switchMemFile('USER.md')")
        time.sleep(0.15)
        page.evaluate("switchMemFile('MEMORY.md')")
        time.sleep(0.15)

        # 6. SECOND BRAIN TAB
        print("Testing Second Brain Tab...", flush=True)
        page.evaluate("show('brain')")
        time.sleep(0.3)

        # 7. ACTIVITY TAB
        print("Testing Activity Tab...", flush=True)
        page.evaluate("show('activity')")
        time.sleep(0.3)
        page.evaluate("filterLogs('all')")
        time.sleep(0.15)
        page.evaluate("filterLogs('hermes')")
        time.sleep(0.15)

        # 8. OPERATOR CHAT TAB
        print("Testing Operator Chat Tab...", flush=True)
        page.evaluate("show('chats')")
        time.sleep(0.3)
        page.evaluate("""() => {
            const bBtn = document.getElementById('botProfileBtn');
            if (bBtn) bBtn.click();
            const mBtn = document.getElementById('modelBtn');
            if (mBtn) mBtn.click();
            const brainBtn = document.getElementById('brainToggleBtn');
            if (brainBtn) brainBtn.click();
        }""")
        time.sleep(0.3)

        # 9. CRON TAB
        print("Testing Cron Tab...", flush=True)
        page.evaluate("show('cron')")
        time.sleep(0.3)

        # 10. WORKFLOWS TAB
        print("Testing Workflows Tab...", flush=True)
        page.evaluate("show('workflows')")
        time.sleep(0.3)
        page.evaluate("filterWorkflows('all')")
        time.sleep(0.15)
        page.evaluate("filterWorkflows('active')")
        time.sleep(0.15)

        # 11. TERMINAL TAB
        print("Testing Terminal Tab...", flush=True)
        page.evaluate("show('terminal')")
        time.sleep(0.3)
        page.evaluate("switchTermTarget('vps')")
        time.sleep(0.2)
        page.evaluate("switchTermTarget('local')")
        time.sleep(0.2)

        # 12. MODALS
        print("Testing Modals...", flush=True)
        # Settings Modal
        page.evaluate("openSettings()")
        time.sleep(0.2)
        page.evaluate("closeSettings()")
        time.sleep(0.15)

        # Log Modal
        page.evaluate("openLogModal()")
        time.sleep(0.2)
        page.evaluate("closeLogModal()")
        time.sleep(0.15)

        # Skill Docs Modal
        page.evaluate("viewSkillDocs('check-env')")
        time.sleep(0.2)
        page.evaluate("closeSkillDocs()")
        time.sleep(0.15)

        # Website New Site Modal
        page.evaluate("openNewSiteModal()")
        time.sleep(0.2)
        page.evaluate("closeNewSiteModal()")
        time.sleep(0.15)

        # Trigger Modal
        page.evaluate("openTriggerModal('test-wf', 'Test Workflow')")
        time.sleep(0.2)
        page.evaluate("closeTriggerModal()")
        time.sleep(0.15)

        browser.close()

run_interaction_tests()

print("\n================== INTERACTION TEST SUMMARY ==================", flush=True)
print(f"Total Page Errors: {len(page_errors)}", flush=True)
for pe in page_errors:
    print(f"  [PAGE ERROR] {pe}", flush=True)

print(f"Total Console Errors: {len(console_errors)}", flush=True)
for ce in console_errors:
    print(f"  [CONSOLE ERROR] {ce}", flush=True)

print(f"Total Console Warnings: {len(console_warnings)}", flush=True)
for cw in console_warnings[:5]:
    print(f"  [WARN] {cw}", flush=True)
