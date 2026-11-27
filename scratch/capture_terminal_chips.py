from playwright.sync_api import sync_playwright
import time

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.goto("http://127.0.0.1:3000", wait_until="domcontentloaded")
    time.sleep(1)

    # Navigate to terminal
    page.evaluate("show('terminal')")
    time.sleep(0.5)

    # 1. Local Windows screenshot
    page.evaluate("switchTermTarget('local')")
    time.sleep(0.5)
    page.locator("#view-terminal .tab-sticky-header").screenshot(path="scratch/terminal_local_chips.png")
    page.screenshot(path="scratch/terminal_local_full.png")
    print("Captured Local Windows terminal screenshots.")

    # 2. Hermes VPS screenshot
    page.evaluate("switchTermTarget('vps')")
    time.sleep(0.5)
    page.locator("#view-terminal .tab-sticky-header").screenshot(path="scratch/terminal_vps_chips.png")
    page.screenshot(path="scratch/terminal_vps_full.png")
    print("Captured Hermes VPS terminal screenshots.")

    browser.close()

