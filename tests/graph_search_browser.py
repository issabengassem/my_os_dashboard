"""Read-only Brave regression for both views of the graph search."""
import json
import os
from pathlib import Path
import re
import sys

from playwright.sync_api import expect, sync_playwright

from brave_audit_browser import navigate

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000").rstrip("/")
BRAVE = os.environ.get("BRAVE_EXECUTABLE") or str(
    Path(os.environ.get("ProgramFiles", r"C:\Program Files"))
    / "BraveSoftware/Brave-Browser/Application/brave.exe"
)
WIDTHS = (390, 667, 1100)


def measure(graph):
    panel = graph.locator("#search-results")
    return panel.evaluate("""panel => {
      const results = [...panel.querySelectorAll('.result')];
      const snippets = results.map(row => row.querySelector('.result-sub'));
      const wraps = snippets.filter(snippet => {
        const range = document.createRange();
        range.selectNodeContents(snippet);
        return range.getClientRects().length > 1;
      }).length;
      const fits = snippets.every(snippet => snippet.scrollWidth <= snippet.clientWidth + 1);
      const labels = results.map(row => row.querySelector('.result-source'));
      return {
        innerWidth, clientWidth: panel.clientWidth, scrollWidth: panel.scrollWidth,
        clientHeight: panel.clientHeight, scrollHeight: panel.scrollHeight,
        results: results.length, wraps, fits,
        labeled: labels.filter(label => label && label.offsetWidth > 0 && label.textContent.trim()).length,
      };
    }""")


def graph_frame(page, target):
    frame = page.locator("#brainIframe")
    frame.scroll_into_view_if_needed(timeout=20000)
    for _ in range(4):
        current = frame.evaluate("el => el.contentWindow.innerWidth")
        if current == target:
            return frame.element_handle().content_frame()
        page.set_viewport_size({"width": page.viewport_size["width"] + target - current, "height": 900})
    raise AssertionError(f"Could not size embedded graph to {target}px")


def verify_result(graph, width, use_keyboard):
    graph.locator("#graph canvas").first.wait_for(timeout=30000)
    search = graph.locator("#search-input")
    search.fill("Tuiglo")
    panel = graph.locator("#search-results")
    first = panel.locator(".result").first
    expect(first).to_be_visible(timeout=15000)
    metrics = measure(graph)
    assert metrics["innerWidth"] == width, metrics
    assert metrics["scrollWidth"] <= metrics["clientWidth"] + 1 and metrics["fits"], metrics
    assert metrics["labeled"] == metrics["results"] and metrics["wraps"] > 0, metrics
    assert metrics["scrollHeight"] > metrics["clientHeight"], metrics
    panel.evaluate("el => { el.scrollTop = 100; }")
    assert panel.evaluate("el => el.scrollTop") > 0
    panel.evaluate("el => { el.scrollTop = 0; }")

    if use_keyboard:
        search.press("ArrowDown")
        search.press("ArrowDown")
        search.press("ArrowUp")
        expect(first).to_have_class(re.compile(r"\bactive\b"))
    note_id = first.get_attribute("data-id")
    title = first.locator(".result-title").text_content()
    if use_keyboard:
        search.press("Enter")
    else:
        # Clicking the new source label should still select its result row.
        first.locator(".result-source").click()
    expect(graph.locator("#search-results")).to_be_hidden()
    expect(graph.locator("#drawer")).to_be_visible()
    expect(graph.locator("#d-title")).to_have_text(title)
    graph.get_by_role("button", name="Read note", exact=True).click()
    expect(graph.locator("#d-content")).to_be_visible()
    expect(graph.locator("#d-content")).not_to_be_empty()
    assert graph.evaluate("new URLSearchParams(location.search).get('node')") == note_id
    search.focus()
    expect(panel).to_be_visible()
    search.press("Escape")
    expect(panel).to_be_hidden()
    return {**metrics, "note": title, "selection": "keyboard" if use_keyboard else "click"}


def verify_long_token(browser):
    context = browser.new_context(viewport={"width": 390, "height": 850}, reduced_motion="reduce")
    page = context.new_page()
    token = "https://example.test/" + "UnbrokenFixtureText" * 67

    def fixture(route):
        response = route.fetch()
        graph = response.json()
        node = graph["nodes"][0]
        node["title"] = "GraphSearchUnbrokenFixture"
        node["summary"] = token
        source = next(source for source in graph["sources"] if source["id"] == node["source"])
        source["label"] = source["short"] = ""
        node.pop("sourceLabel", None)
        route.fulfill(response=response, json=graph)

    page.route("**/second-brain/data/graph.json", fixture)
    page.goto(BASE + "/second-brain/index.html", wait_until="domcontentloaded", timeout=60000)
    page.locator("#graph canvas").first.wait_for(timeout=30000)
    page.locator("#search-input").fill("GraphSearchUnbrokenFixture")
    expect(page.locator("#search-results .result-source")).to_have_text("Source unavailable.")
    expect(page.locator("#search-results .result-sub")).to_have_text(token)
    metrics = measure(page)
    assert metrics["scrollWidth"] <= metrics["clientWidth"] + 1 and metrics["fits"] and metrics["wraps"] == 1, metrics
    page.locator("#search-results .result-source").click()
    expect(page.locator("#d-title")).to_have_text("GraphSearchUnbrokenFixture")
    context.close()
    return {**metrics, "tokenLength": len(token), "sourceFallback": True}


def run():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=BRAVE, args=["--enable-unsafe-swiftshader"])
        for width in WIDTHS:
            # The iframe is inset inside the dashboard shell. Size the outer page
            # to obtain the requested inner CSS viewport.
            outer_width = width + (285 if width > 880 else 34)
            context = browser.new_context(viewport={"width": outer_width, "height": 900}, reduced_motion="reduce")
            context.route("**/api/**", lambda route: route.continue_()
                          if route.request.method in ("GET", "HEAD") else route.abort())
            errors = []
            page = context.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.goto(BASE, wait_until="domcontentloaded", timeout=60000)
            navigate(page, "brain")
            embedded = graph_frame(page, width)
            print(json.dumps({"view": "embedded", **verify_result(embedded, width, use_keyboard=True)}), flush=True)
            with page.expect_popup() as opened:
                page.get_by_role("link", name=re.compile(r"open fullscreen", re.I)).click()
            popup = opened.value
            popup.on("pageerror", lambda error: errors.append(str(error)))
            popup.wait_for_url("**/second-brain/index.html", timeout=20000)
            popup.set_viewport_size({"width": width, "height": 900})
            assert "/second-brain/" in popup.url
            print(json.dumps({"view": "standalone", **verify_result(popup, width, use_keyboard=False)}), flush=True)
            assert not errors, errors
            context.close()
        print(json.dumps({"view": "long-token fixture", **verify_long_token(browser)}), flush=True)
        browser.close()


if __name__ == "__main__":
    run()
