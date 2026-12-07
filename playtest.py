"""Play Pocket Cup end-to-end with the keyboard, like a player."""
import os

from playwright.sync_api import sync_playwright

BASE = "http://localhost:8080"
CHROME = "/home/hatch/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome"

errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.goto(BASE + "/")
    page.wait_for_timeout(800)
    print("title status:", page.text_content("#status"))
    assert "Pocket Cup" in (page.text_content("#status") or "")

    page.keyboard.press("Enter")
    page.wait_for_timeout(1000)
    print("after kick-off:", page.text_content("#status"))
    assert "Kick-off" in (page.text_content("#status") or "")

    # Drive up the pitch, pass, shoot, sprint — then let the match run.
    page.keyboard.down("ArrowRight")
    page.wait_for_timeout(1500)
    page.keyboard.press("Space")
    page.wait_for_timeout(600)
    page.keyboard.press("KeyK")
    page.wait_for_timeout(600)
    page.keyboard.down("Shift")
    page.wait_for_timeout(1200)
    page.keyboard.up("Shift")
    page.keyboard.up("ArrowRight")
    page.keyboard.down("ArrowUp")
    page.wait_for_timeout(900)
    page.keyboard.up("ArrowUp")
    page.keyboard.press("KeyP")
    page.wait_for_timeout(400)
    print("paused status:", page.text_content("#status"))
    assert "Paused" in (page.text_content("#status") or "")
    page.keyboard.press("KeyP")
    page.wait_for_timeout(400)
    print("resumed status:", page.text_content("#status"))

    # Let the match run with some steering; watch for goal announcements.
    for _ in range(12):
        page.keyboard.down("ArrowRight")
        page.wait_for_timeout(700)
        page.keyboard.up("ArrowRight")
        page.keyboard.down("ArrowLeft")
        page.wait_for_timeout(500)
        page.keyboard.up("ArrowLeft")
        if _ % 3 == 2:
            page.keyboard.press("Space")
        if _ % 4 == 3:
            page.keyboard.press("KeyK")
    print("late status:", page.text_content("#status"))

    # The canvas must be painting a real scene, not a blank frame.
    shot = page.screenshot(path="/tmp/soccer-playtest.jpg", type="jpeg", quality=80)
    print("playtest screenshot bytes:", len(shot))
    assert len(shot) > 20000, "canvas looks blank"
    print("page errors:", errors if errors else "none")
    assert not errors, f"page errors: {errors}"
    browser.close()
print("PLAYTEST OK")
