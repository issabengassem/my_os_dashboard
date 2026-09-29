from playwright.sync_api import sync_playwright
import time

with sync_playwright() as p:
    browser = p.chromium.launch()
    # Exact viewport from user metadata: 1536x730
    page = browser.new_page(viewport={'width': 1536, 'height': 730})
    
    # 1. Test Website OS
    page.goto('http://localhost:3001/websites')
    time.sleep(1)
    
    # Check if page is scrollable or fits viewport
    scroll_height = page.evaluate("document.documentElement.scrollHeight")
    client_height = page.evaluate("document.documentElement.clientHeight")
    print(f"Website OS - scrollHeight: {scroll_height}, clientHeight: {client_height}")
    page.screenshot(path='scratch/user_view_websites_top.png')
    
    # Try scrolling mouse wheel
    page.mouse.wheel(0, 500)
    time.sleep(0.5)
    page.screenshot(path='scratch/user_view_websites_scrolled.png')
    
    # 2. Test Design Studio (Studio tab)
    page.goto('http://localhost:3001/design')
    time.sleep(1)
    page.click("button[data-dtab='studio']")
    time.sleep(1)
    page.screenshot(path='scratch/user_view_design_studio_top.png')
    page.mouse.wheel(0, 500)
    time.sleep(0.5)
    page.screenshot(path='scratch/user_view_design_studio_scrolled.png')
    
    # 3. Test Design Studio (Create tab)
    page.click("button[data-dtab='create']")
    time.sleep(1)
    page.screenshot(path='scratch/user_view_design_create_top.png')
    
    browser.close()
print("All user viewport tests complete!")
