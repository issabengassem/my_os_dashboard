from playwright.sync_api import sync_playwright
import time

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    
    # Test mobile 375px
    page = browser.new_page(viewport={"width": 375, "height": 667})
    page.goto("http://127.0.0.1:3000", wait_until="domcontentloaded")
    time.sleep(1)
    
    # Switch view using show function
    page.evaluate("show('workflows')")
    time.sleep(0.5)
    page.evaluate("window.scrollTo(0, 400)")
    time.sleep(0.5)
    page.screenshot(path="scratch/test_workflows_mobile.png")
    
    wf_mob = page.evaluate("""() => {
        const el = document.querySelector('#view-workflows .tab-sticky-header');
        return el ? Math.round(el.getBoundingClientRect().top) : null;
    }""")
    print("Mobile workflows sticky top:", wf_mob, flush=True)
    
    browser.close()
    print("Mobile test completed successfully!", flush=True)
