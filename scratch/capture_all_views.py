from playwright.sync_api import sync_playwright
import time
from pathlib import Path

out_dir = Path("scratch/design_audit")
out_dir.mkdir(parents=True, exist_ok=True)

views = ["home", "workflows", "terminal", "skills", "memory", "brain", "activity", "chats", "cron", "websites", "design"]

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    page.goto("http://127.0.0.1:3000", wait_until="domcontentloaded")
    time.sleep(1)
    
    for v in views:
        page.evaluate(f"show('{v}')")
        time.sleep(0.4)
        page.screenshot(path=str(out_dir / f"{v}.png"))
        print(f"Captured {v}.png")
        
    browser.close()
    print("All views captured!")

