from playwright.sync_api import sync_playwright
import time

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 1536, 'height': 800})
    page.goto('http://localhost:3001/websites')
    time.sleep(1)
    
    # 1. Take initial screenshot
    page.screenshot(path='scratch/website_os_layout_top.png')
    
    # 2. Scroll copy tab
    page.click("button[data-wtab='copy']")
    time.sleep(0.5)
    
    # Click to expand accordion or scroll
    page.screenshot(path='scratch/website_os_copy_expanded.png')
    
    # Test scrolling the canvas vs scrolling the inspector
    page.hover("#wInspectorPanel")
    page.mouse.wheel(0, 300)
    time.sleep(0.5)
    page.screenshot(path='scratch/website_os_inspector_scrolled.png')
    
    browser.close()
print("Website OS test done!")
