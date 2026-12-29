"""Uses the page in Chromium, on a desk and on a phone, and asks axe-core about it.

python bench/check_page.py [axe.min.js] [--pictures]
"""

from __future__ import annotations

import functools
import pathlib
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import Page, expect, sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
CARD = """
  .lead, form, footer, .first h2, #why, #hints, main > section:not(.first) { display: none !important }
  body { height: 630px; overflow: hidden } header, main { max-width: none; padding: 0 60px }
  h1 { font-size: 100px; padding-top: 66px } .first { margin-top: 76px } #row { flex-wrap: nowrap } #row span { flex: 1 1 0; height: 150px }
"""
WIDE = """w => [...document.querySelectorAll("body *")].filter(e => e.getBoundingClientRect().right > w)
  .map(e => e.outerHTML.slice(0, 120)).slice(-3)"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_: object) -> None:
        pass


def use(page: Page, address: str) -> None:
    answer, said = page.locator("#answer"), page.locator("#said")
    page.goto(address)
    expect(answer).to_have_text("You asked for 12. 8 are enough.")
    expect(page.locator("#row .off")).to_have_count(4)
    expect(page.locator("#hints li")).to_have_count(4)
    expect(said).to_have_text("Refused: it is 1 too short.")
    page.fill("#try", "Kq7!vX2m")
    expect(said).to_contain_text("Passes these rules.")
    page.fill("#config", "minlen = 12\ndcredit = -1")
    expect(answer).to_have_text("12 characters, as it says.")
    page.fill("#try", "şğöçşğ")
    expect(said).to_have_text("Refused: it needs a digit.")
    page.fill("#config", "minlenght = 14\nminlen = 14")
    expect(answer).to_have_text("8 characters, as it says.")
    expect(page.locator("#hints")).to_contain_text("The reading stops here")
    page.fill("#config", "minlen = 100000")
    expect(answer).to_contain_text("too large")
    page.fill("#config", "<img src=x> = 1")
    expect(page.locator("img")).to_have_count(0)


def main() -> None:
    server = ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT / "site")))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    address = f"http://127.0.0.1:{server.server_port}/"
    axe = [a for a in sys.argv[1:] if a.endswith(".js")]
    with sync_playwright() as play:
        browser = play.chromium.launch()
        for width, height in ((1280, 900), (390, 844), (320, 640)):
            page = browser.new_context(viewport={"width": width, "height": height}, bypass_csp=bool(axe)).new_page()
            said: list[str] = []
            page.on("console", lambda m, said=said: said.append(m.text))
            page.on("pageerror", lambda e, said=said: said.append(str(e)))
            outside: list[str] = []
            page.on("request", lambda r, o=outside: None if r.url.startswith((address, "data:")) else o.append(r.url))
            use(page, address)
            page.goto("about:blank")
            page.goto(address)
            expect(page.locator("#answer")).to_contain_text("8 are enough")
            for text in (None, "minlen = 60", "x" * 200):
                if text:
                    page.fill("#config", text)
                wide = page.evaluate(WIDE, width)
                assert page.evaluate("document.documentElement.scrollWidth") <= width, f"wider than {width}: {wide}"
                if axe:
                    page.evaluate(pathlib.Path(axe[0]).read_text("utf-8"))
                    found = page.evaluate("axe.run().then(r => r.violations.map(v => [v.id, v.nodes[0].html]))")
                    assert not found, found
            assert not said, said
            assert not outside, outside
            print(f"{width} x {height}: fine")
        if "--pictures" in sys.argv:
            card = browser.new_context(viewport={"width": 1200, "height": 630}, bypass_csp=True).new_page()
            card.goto(address)
            expect(card.locator("#answer")).to_contain_text("8 are enough")
            card.add_style_tag(content=CARD)
            card.evaluate("document.fonts.ready")
            card.screenshot(path=str(ROOT / "site" / "card.png"))
            demo = browser.new_page(viewport={"width": 1280, "height": 1240})
            demo.goto(address)
            expect(demo.locator("#answer")).to_contain_text("8 are enough")
            demo.evaluate("document.fonts.ready")
            demo.screenshot(path=str(ROOT / "docs" / "demo.png"))
        browser.close()


if __name__ == "__main__":
    main()
