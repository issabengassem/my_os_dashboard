from playwright.sync_api import sync_playwright
import time

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 1536, 'height': 800})
    page.goto('http://localhost:3001/websites')
    time.sleep(1)
    
    # Check computed styles before scroll
    pos = page.evaluate("window.getComputedStyle(document.getElementById('wCanvasStage')).position")
    top_pos = page.evaluate("window.getComputedStyle(document.getElementById('wCanvasStage')).top")
    box_before = page.evaluate("document.getElementById('wCanvasStage').getBoundingClientRect()")
    print(f"wCanvasStage position: {pos}, top: {top_pos}, initial rect: {box_before}")
    
    # Scroll down 400px
    page.evaluate('window.scrollTo(0, 400)')
    time.sleep(0.5)
    box_after = page.evaluate("document.getElementById('wCanvasStage').getBoundingClientRect()")
    print(f"wCanvasStage rect after 400px window scroll: {box_after}")
    
    page.screenshot(path='scratch/scroll_final_websites.png')
    
    # Check Design Studio
    page.goto('http://localhost:3001/design')
    time.sleep(1)
    page.click("button[data-dtab='studio']")
    time.sleep(1)
    studio_pos = page.evaluate("window.getComputedStyle(document.getElementById('dStudioLeftViewer')).position")
    studio_before = page.evaluate("document.getElementById('dStudioLeftViewer').getBoundingClientRect()")
    print(f"dStudioLeftViewer position: {studio_pos}, initial rect: {studio_before}")
    page.evaluate('window.scrollTo(0, 400)')
    time.sleep(0.5)
    studio_after = page.evaluate("document.getElementById('dStudioLeftViewer').getBoundingClientRect()")
    print(f"dStudioLeftViewer rect after 400px window scroll: {studio_after}")
    page.screenshot(path='scratch/scroll_final_studio.png')
    
    browser.close()
print("Done checking!")
