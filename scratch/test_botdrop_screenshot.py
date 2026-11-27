from playwright.sync_api import sync_playwright
import time

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    
    page.goto("http://127.0.0.1:3000", wait_until="domcontentloaded")
    time.sleep(1)
    
    # Open chats view
    page.evaluate("show('chats')")
    time.sleep(0.5)
    
    # Put high-contrast bright text behind where the dropdown appears
    page.evaluate("""() => {
        const conv = document.getElementById('conv');
        if (conv) {
            conv.innerHTML = '<div style="background:red; color:white; font-size:18px; font-weight:bold; padding:20px; margin-bottom:10px;">THIS TEXT MUST NOT BE VISIBLE THROUGH THE DROPDOWN AT ALL</div>' + conv.innerHTML;
        }
    }""")
    time.sleep(0.3)
    
    # Click botProfileBtn to open the dropdown
    page.click('#botProfileBtn')
    time.sleep(0.4)
    
    page.screenshot(path="scratch/botdrop_verified.png")
    
    # Check computed background and opacity of #botDrop
    drop_info = page.evaluate("""() => {
        const el = document.getElementById('botDrop');
        const cs = window.getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return {
            bg: cs.backgroundColor,
            opacity: cs.opacity,
            backdrop: cs.backdropFilter,
            rect: { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
        };
    }""")
    print("botDrop computed properties:", drop_info)
    
    browser.close()
    print("Screenshot saved to scratch/botdrop_verified.png")

