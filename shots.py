"""Capture the entry's screenshots from the staged scenes, as JPEGs."""
import json
import os

from playwright.sync_api import sync_playwright

BASE = "http://localhost:8080"
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "screenshots")
CHROME = "/home/hatch/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome"

with open(os.path.join(HERE, "shots.json")) as f:
    shots = json.load(f)

# Collect console errors and failed requests: the game must load with none.
errors = []
failed = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("requestfailed", lambda r: failed.append(r.url))
    page.on("request", lambda r: failed.append("NET:" + r.url) if r.url.startswith("http") and "localhost:8080" not in r.url else None)
    for shot in shots:
        page.goto(f"{BASE}/{shot['query']}")
        page.wait_for_function("window.__shotReady === true", timeout=60000)
        page.wait_for_timeout(400)
        path = os.path.join(OUT, shot["name"])
        page.screenshot(path=path, type="jpeg", quality=88)
        size = os.path.getsize(path)
        print(f"{shot['name']}: {size} bytes")
    print("page errors:", errors if errors else "none")
    print("failed/external requests:", failed if failed else "none")
    browser.close()
