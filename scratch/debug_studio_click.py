from playwright.sync_api import sync_playwright
import time

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={'width': 1536, 'height': 800})
    page.on('console', lambda msg: print(f"CONSOLE: {msg.type}: {msg.text}"))
    page.on('pageerror', lambda err: print(f"PAGE ERROR: {err}"))
    page.goto('http://localhost:3001/design')
    time.sleep(1)
    print("Clicking studio tab...")
    page.click("button[data-dtab='studio']")
    time.sleep(1)
    hidden = page.evaluate("document.getElementById('dTab-studio').classList.contains('hidden')")
    print(f"dTab-studio is hidden: {hidden}")
    browser.close()
