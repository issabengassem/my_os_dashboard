import json
import time
from playwright.sync_api import sync_playwright

views = [
    'home', 'websites', 'design', 'skills', 'memory',
    'brain', 'activity', 'chats', 'cron', 'workflows', 'terminal'
]

console_errors = []
console_warnings = []
page_errors = []
failed_requests = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})

    def on_console(msg):
        if msg.type == 'error':
            console_errors.append(msg.text)
        elif msg.type == 'warning':
            console_warnings.append(msg.text)

    def on_page_error(exc):
        page_errors.append(str(exc))

    def on_response(resp):
        if resp.status >= 400 and not resp.url.endswith('/favicon.ico'):
            failed_requests.append({
                'url': resp.url,
                'status': resp.status,
                'status_text': resp.status_text
            })

    page.on('console', on_console)
    page.on('pageerror', on_page_error)
    page.on('response', on_response)

    print("Navigating to http://127.0.0.1:3000 ...", flush=True)
    page.goto("http://127.0.0.1:3000", wait_until="domcontentloaded", timeout=15000)
    time.sleep(2)

    # 1. Audit each view
    view_results = {}
    for v in views:
        print(f"Auditing view: {v} ...")
        # switch to view
        page.evaluate(f"show('{v}')")
        time.sleep(1)

        # Check view display and dimensions
        info = page.evaluate(f"""() => {{
            const el = document.getElementById('view-{v}');
            if (!el) return {{ exists: false }};
            const cs = window.getComputedStyle(el);
            const rect = el.getBoundingClientRect();
            
            // Check for horizontal overflow inside this view
            const scrollWidth = el.scrollWidth;
            const clientWidth = el.clientWidth;
            const hasHOverflow = scrollWidth > clientWidth + 5; // tolerance
            
            // Check for buttons with inline onclick and verify function existence
            const buttons = Array.from(el.querySelectorAll('button[onclick], a[onclick]'));
            const brokenHandlers = [];
            for (const b of buttons) {{
                const oc = b.getAttribute('onclick') || '';
                // extract function call name if simple
                const match = oc.match(/^([a-zA-Z0-9_$]+)\\(/);
                if (match) {{
                    const fnName = match[1];
                    if (typeof window[fnName] !== 'function') {{
                        brokenHandlers.push({{ text: b.innerText.trim().slice(0, 30), fn: fnName, onclick: oc }});
                    }}
                }}
            }}

            return {{
                exists: true,
                display: cs.display,
                scrollWidth,
                clientWidth,
                hasHOverflow,
                brokenHandlers
            }};
        }}""")
        view_results[v] = info

    # 2. Audit Modals
    modals = [
        'confirmModal', 'logModal', 'settingsModal', 'skillDocsModal',
        'wAssetModal', 'wfPayloadModal', 'wfTriggerModal', 'wNewSiteModal'
    ]
    modal_results = {}
    for m in modals:
        minfo = page.evaluate(f"""(modalId) => {{
            const el = document.getElementById(modalId);
            if (!el) return {{ exists: false }};
            const innerCard = el.querySelector('.card, [class*="card"]');
            return {{
                exists: true,
                hasCard: !!innerCard,
                classes: el.className
            }};
        }}""", m)
        modal_results[m] = minfo

    # 3. Check document getElementById calls in index.html to see which ones fail
    missing_ids = page.evaluate("""() => {
        // Collect all getElementById strings in inline scripts
        const scripts = Array.from(document.querySelectorAll('script:not([src])')).map(s => s.textContent).join('\\n');
        const regex = /getElementById\\(['"]([^'"]+)['"]\\)/g;
        const ids = new Set();
        let match;
        while ((match = regex.exec(scripts)) !== null) {
            ids.add(match[1]);
        }
        const missing = [];
        for (const id of ids) {
            // some IDs might be dynamic template strings or inside modals
            if (!document.getElementById(id)) {
                missing.push(id);
            }
        }
        return { totalChecked: ids.size, missing };
    }""")

    # 4. Check Dropdown Interactions
    print("Testing dropdown interactions...")
    page.evaluate("show('chats')")
    time.sleep(0.5)

    dropdown_test = page.evaluate("""() => {
        const btn = document.getElementById('botProfileBtn');
        const drop = document.getElementById('botDrop');
        if (!btn || !drop) return { success: false, reason: 'botProfileBtn or botDrop missing' };
        
        btn.click();
        const isOpen = !drop.classList.contains('hidden') && drop.style.display !== 'none';
        
        // click outside
        document.body.click();
        const isClosed = drop.classList.contains('hidden') || drop.style.display === 'none';
        
        return {
            btnExists: true,
            dropExists: true,
            openedOnClick: isOpen,
            closedOnClickOutside: isClosed
        };
    }""")

    browser.close()

audit_summary = {
    "console_errors": console_errors,
    "console_warnings": console_warnings,
    "page_errors": page_errors,
    "failed_requests": failed_requests,
    "views": view_results,
    "modals": modal_results,
    "missing_dom_ids": missing_ids,
    "dropdown_test": dropdown_test
}

with open('scratch/code_reviewer_audit_results.json', 'w', encoding='utf-8') as f:
    json.dump(audit_summary, f, indent=2)

print("\n--- AUDIT RESULTS SUMMARY ---")
print(f"Page Errors: {len(page_errors)}")
for pe in page_errors:
    print(f"  ❌ {pe}")

print(f"Console Errors: {len(console_errors)}")
for ce in console_errors:
    print(f"  ❌ {ce}")

print(f"Failed HTTP Requests: {len(failed_requests)}")
for fr in failed_requests:
    print(f"  ❌ {fr['status']} {fr['url']}")

print(f"Missing DOM IDs referenced by getElementById: {len(missing_ids['missing'])} / {missing_ids['totalChecked']}")
print(f"Broken Onclick Handlers across views:")
for v, r in view_results.items():
    if r.get('brokenHandlers'):
        print(f"  In view {v}: {r['brokenHandlers']}")

print(f"Dropdown Test: {dropdown_test}")
