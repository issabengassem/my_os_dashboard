from playwright.sync_api import sync_playwright
import time

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 1536, 'height': 800})
    page.goto('http://localhost:3001/design')
    time.sleep(1)
    page.click("button[data-dtab='studio']")
    time.sleep(1)
    
    rect_before = page.evaluate("document.getElementById('dStudioLeftViewer').getBoundingClientRect()")
    print("dStudioLeftViewer before scroll:", rect_before)
    
    # Scroll page 400px
    page.evaluate('window.scrollTo(0, 400)')
    time.sleep(0.5)
    
    rect_after = page.evaluate("document.getElementById('dStudioLeftViewer').getBoundingClientRect()")
    print("dStudioLeftViewer after scroll:", rect_after)
    
    page.screenshot(path='scratch/studio_scroll_check.png')
    browser.close()
