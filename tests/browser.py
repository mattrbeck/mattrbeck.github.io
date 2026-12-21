"""Run from the repo root with Python Playwright and Chromium installed."""
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urljoin, urlsplit

from playwright.sync_api import sync_playwright

ORIGIN = "https://mattrb.com"
PAGES = ["/", "/about/", "/projects/", "/blog/", "/blog/squarespace-threat/", "/resume/", "/404.html"]


def verify(browser, root, theme, scheme, width, javascript):
    winter = theme == "winter"
    page = browser.new_page(
        viewport={"width": width, "height": 760}, has_touch=True,
        color_scheme=scheme, java_script_enabled=javascript,
        reduced_motion="reduce", timezone_id="America/Los_Angeles",
    )
    errors = []
    if winter and javascript:
        page.add_init_script("""
          window.draws = 0;
          const clear = CanvasRenderingContext2D.prototype.clearRect;
          CanvasRenderingContext2D.prototype.clearRect = function (...args) {
            window.draws++;
            return clear.apply(this, args);
          };
        """)
    page.on("pageerror", lambda error: errors.append(str(error)))
    if javascript:
        page.clock.set_fixed_time("2026-09-23T01:56:00Z")

    def local(path):
        file = root / path.lstrip("/")
        return file / "index.html" if file.is_dir() else file

    def serve(route):
        url = urlsplit(route.request.url)
        if url.netloc != "mattrb.com":
            return route.abort()
        file = local(url.path)
        if not file.is_file() or not file.resolve().is_relative_to(root):
            errors.append(url.path)
            return route.abort()
        inactive = ("coastal", "resume-theme", "solar.js") if winter else ("winter",)
        if any(name in url.path for name in inactive):
            errors.append("Inactive asset " + url.path)
        route.fulfill(path=file)

    page.route("**/*", serve)
    for path in PAGES:
        page.goto(ORIGIN + path, wait_until="domcontentloaded")
        page.evaluate("document.fonts.ready")
        if javascript and not winter and path == "/projects/" and scheme == "light":
            assert page.evaluate("""() => {
              const bg = getComputedStyle(document.body).backgroundImage;
              const sky = getComputedStyle(document.documentElement).getPropertyValue("--sky-0");
              const probe = document.createElement("span");
              probe.style.color = sky;
              document.body.append(probe);
              const top = getComputedStyle(probe).color;
              probe.remove();
              return bg.includes("linear-gradient") && bg.includes(top);
            }""")
        assert not errors, (path, errors)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (path, width)
        assert page.locator("canvas").count() == int(winter and javascript), path
        assert page.locator("html[data-dark]").count() == int(not winter and javascript)
        if path != "/resume/":
            assert page.evaluate('document.fonts.check(\'16px "Josefin Sans"\')')
        for url in page.locator("a[href]").evaluate_all("(links) => links.map(a => a.getAttribute('href'))"):
            target = urlsplit(urljoin(page.url, url))
            if target.netloc == "mattrb.com":
                assert local(target.path).is_file(), url
        if path == "/resume/":
            page.emulate_media(media="print")
            assert page.locator(".resume").evaluate("e => getComputedStyle(e).color") == "rgb(0, 0, 0)"
            assert not page.locator("#print-button").is_visible()
            page.emulate_media(media="screen")
        if path == "/" and javascript:
            assert page.locator(".links a").first.evaluate("e => getComputedStyle(e).transitionDuration") == "0s"
            page.keyboard.press("Tab")
            page.locator(".ride-backdrop a").first.focus()
            page.evaluate("""document.addEventListener('click', event => {
                if (!event.target.closest('.ride-backdrop a')) return;
                window.consumed = event.defaultPrevented;
                event.preventDefault();
            })""")
            page.keyboard.press("Enter")
            assert page.evaluate("window.consumed") is False
            page.touchscreen.tap(width // 2, 750)
            assert page.evaluate("window.consumed") is True
            assert page.locator(".ride-chip.active").count() == 1
            page.touchscreen.tap(width // 2, 750)
            assert page.evaluate("window.consumed") is False
            if winter:
                assert page.locator(".santa-hat").is_disabled()
                assert not page.locator(".snow-toggle").is_visible()
                page.emulate_media(reduced_motion="no-preference")
                page.get_by_role("button", name="Pause snowfall").click()
                assert page.locator(".snow-toggle").evaluate(
                    "e => getComputedStyle(e, '::before').borderLeftWidth === '11px'"
                )
                count = page.evaluate("draws")
                page.wait_for_timeout(200)
                assert page.evaluate("draws") == count
                page.reload(wait_until="domcontentloaded")
                page.get_by_role("button", name="Resume snowfall").click()
                assert page.locator(".santa-hat").is_enabled()
                page.wait_for_function("draws > 2")
                page.emulate_media(reduced_motion="reduce")
    assert not errors, errors
    page.close()
    print("Passed", theme, scheme, width, "JS", javascript, flush=True)


with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    root = Path(tmp).resolve() / "site"
    shutil.copytree(".", root, ignore=shutil.ignore_patterns(".git", "node_modules", ".venv"))
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    for theme in ("winter", "coastal"):
        subprocess.run(["node", "scripts/theme.mjs", theme], cwd=root, check=True)
        subprocess.run(["node", "scripts/theme.mjs", "--check"], cwd=root, check=True)
        for scheme, width, js in [("light", 320, True), ("dark", 1440, True), ("dark", 390, False)]:
            verify(browser, root, theme, scheme, width, js)
    browser.close()
