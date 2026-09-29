from playwright.sync_api import sync_playwright
import time

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={'width': 1536, 'height': 800})
    
    # 1. Test Website OS
    page.goto('http://localhost:3001/websites')
    time.sleep(1)
    page.screenshot(path='scratch/scroll_verified_websites_top.png')
    page.evaluate('window.scrollTo(0, 500)')
    time.sleep(0.5)
    page.screenshot(path='scratch/scroll_verified_websites_scrolled.png')
    
    # 2. Test Design Studio (Studio tab)
    page.goto('http://localhost:3001/design')
    time.sleep(1)
    page.click("button[data-dtab='studio']")
    time.sleep(1)
    page.screenshot(path='scratch/scroll_verified_studio_top.png')
    page.evaluate('window.scrollTo(0, 500)')
    time.sleep(0.5)
    page.screenshot(path='scratch/scroll_verified_studio_scrolled.png')
    
    browser.close()
print('Verified screenshots saved!')
