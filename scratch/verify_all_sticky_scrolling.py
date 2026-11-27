import time
import sys
from playwright.sync_api import sync_playwright

def run_tests():
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        
        print("Navigating to http://127.0.0.1:3000...", flush=True)
        page.goto("http://127.0.0.1:3000", wait_until="domcontentloaded")
        time.sleep(1.5)
        
        # Test 1: Home View Scrolling & Topbar Opacity
        print("\n--- Testing Home View Sticky & Header Opacity ---", flush=True)
        page.click('button[data-view="home"]')
        time.sleep(0.5)
        page.evaluate("window.scrollTo(0, 600)")
        time.sleep(0.5)
        page.screenshot(path="scratch/test_home_scrolled.png")
        
        home_sticky = page.evaluate("""() => {
            const el = document.querySelector('#view-home .tab-sticky-header');
            if (!el) return null;
            const rect = el.getBoundingClientRect();
            const cs = window.getComputedStyle(el);
            return { top: Math.round(rect.top), position: cs.position, zIndex: cs.zIndex };
        }""")
        print(f"Home sticky element: {home_sticky}", flush=True)
        
        # Test 2: Workflows View
        print("\n--- Testing Workflows View Sticky ---", flush=True)
        page.click('button[data-view="workflows"]')
        time.sleep(1)
        wf_top_initial = page.evaluate("""() => {
            const el = document.querySelector('#view-workflows .tab-sticky-header');
            return Math.round(el.getBoundingClientRect().top);
        }""")
        print(f"Workflows bar top before scroll: {wf_top_initial}px", flush=True)
        
        # Scroll down 600px
        page.evaluate("window.scrollTo(0, 600)")
        time.sleep(0.5)
        page.screenshot(path="scratch/test_workflows_scrolled.png")
        
        wf_sticky = page.evaluate("""() => {
            const el = document.querySelector('#view-workflows .tab-sticky-header');
            if (!el) return null;
            const rect = el.getBoundingClientRect();
            const cs = window.getComputedStyle(el);
            const searchInput = document.getElementById('wfSearchInput');
            const searchRect = searchInput ? searchInput.getBoundingClientRect() : null;
            return {
                top: Math.round(rect.top),
                position: cs.position,
                zIndex: cs.zIndex,
                searchVisible: searchRect ? (searchRect.top >= 53 && searchRect.bottom <= window.innerHeight) : false,
                searchTop: searchRect ? Math.round(searchRect.top) : null
            };
        }""")
        print(f"Workflows sticky element after 600px scroll: {wf_sticky}", flush=True)
        
        # Test 3: Terminal View
        print("\n--- Testing Terminal View Sticky ---", flush=True)
        page.click('button[data-view="terminal"]')
        time.sleep(0.5)
        
        # Switch to Hermes VPS tab to check chips
        page.click('#termTabVps')
        time.sleep(0.3)
        
        # Scroll down 400px
        page.evaluate("window.scrollTo(0, 400)")
        time.sleep(0.5)
        page.screenshot(path="scratch/test_terminal_scrolled_vps.png")
        
        term_sticky = page.evaluate("""() => {
            const el = document.querySelector('#view-terminal .tab-sticky-header');
            if (!el) return null;
            const rect = el.getBoundingClientRect();
            const cs = window.getComputedStyle(el);
            const vpsChips = document.getElementById('termChipsVps');
            const vpsRect = vpsChips ? vpsChips.getBoundingClientRect() : null;
            return {
                top: Math.round(rect.top),
                position: cs.position,
                zIndex: cs.zIndex,
                vpsChipsTop: vpsRect ? Math.round(vpsRect.top) : null
            };
        }""")
        print(f"Terminal sticky element after 400px scroll: {term_sticky}", flush=True)
        
        # Test 4: Skills View
        print("\n--- Testing Skills View Sticky ---", flush=True)
        page.click('button[data-view="skills"]')
        time.sleep(0.5)
        page.evaluate("window.scrollTo(0, 400)")
        time.sleep(0.5)
        page.screenshot(path="scratch/test_skills_scrolled.png")
        skills_sticky = page.evaluate("""() => {
            const el = document.querySelector('#view-skills .tab-sticky-header');
            return el ? Math.round(el.getBoundingClientRect().top) : null;
        }""")
        print(f"Skills sticky top after scroll: {skills_sticky}px", flush=True)

        # Test 5: Memory View
        print("\n--- Testing Memory View Sticky ---", flush=True)
        page.click('button[data-view="memory"]')
        time.sleep(0.5)
        page.evaluate("window.scrollTo(0, 400)")
        time.sleep(0.5)
        page.screenshot(path="scratch/test_memory_scrolled.png")
        mem_sticky = page.evaluate("""() => {
            const el = document.querySelector('#view-memory .tab-sticky-header');
            return el ? Math.round(el.getBoundingClientRect().top) : null;
        }""")
        print(f"Memory sticky top after scroll: {mem_sticky}px", flush=True)

        browser.close()
        print("\nAll Playwright tests completed successfully!", flush=True)

if __name__ == "__main__":
    run_tests()
