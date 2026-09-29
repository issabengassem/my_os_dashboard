import sys
import codecs
from playwright.sync_api import sync_playwright
import time

sys.stdout = codecs.getwriter("utf-8")(sys.stdout.detach())

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={'width': 1536, 'height': 730})
    page.goto('http://localhost:3001/websites')
    time.sleep(1)
    
    # Select Tuiglo Store
    page.select_option("#wSiteSelect", "tuiglo-store")
    time.sleep(1)
    
    # Click Graphics tab
    page.click("button[data-wtab='graphics']")
    time.sleep(1)
    
    # Verify all images loaded
    cards_info = page.evaluate("""() => {
        const cards = document.querySelectorAll('#wGraphicsCardList .card');
        const results = [];
        cards.forEach(c => {
            const title = c.querySelector('h5')?.innerText;
            const img = c.querySelector('img');
            results.push({
                title: title,
                src: img?.src,
                complete: img?.complete,
                naturalWidth: img?.naturalWidth,
                naturalHeight: img?.naturalHeight
            });
        });
        return results;
    }""")
    print(f"Cards rendered: {len(cards_info)}")
    for c in cards_info:
        print(f"Title: {c['title']} | complete: {c['complete']} | width: {c['naturalWidth']} | src: {c['src']}")
        
    page.screenshot(path='scratch/tuiglo_graphics_verified.png')
    browser.close()
print("Done!")
