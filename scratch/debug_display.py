from playwright.sync_api import sync_playwright
import time

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 1536, 'height': 800})
    page.goto('http://localhost:3001/design')
    time.sleep(1)
    
    print('view-design on:', page.evaluate("document.getElementById('view-design').classList.contains('on')"))
    page.click("button[data-dtab='studio']")
    time.sleep(1)
    print('dTab-studio hidden:', page.evaluate("document.getElementById('dTab-studio').classList.contains('hidden')"))
    print('dTab-studio display:', page.evaluate("window.getComputedStyle(document.getElementById('dTab-studio')).display"))
    print('dTab-studio parent display:', page.evaluate("window.getComputedStyle(document.getElementById('dTab-studio').parentElement).display"))
    print('dStudioLeftViewer display:', page.evaluate("window.getComputedStyle(document.getElementById('dStudioLeftViewer')).display"))
    print('dStudioLeftViewer parent class:', page.evaluate("document.getElementById('dStudioLeftViewer').parentElement.className"))
    browser.close()
