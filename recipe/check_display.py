"""Render local recipe/render.js fixtures against a local copy of TRMNL's framework."""
from pathlib import Path
import shutil
from io import BytesIO
from PIL import Image
from playwright.sync_api import sync_playwright

assets = Path('.race-cache/framework')
fixtures = Path('.race-cache/recipe')
panels = {
    'color': 'og screen--md screen--color-full',
    'og': 'og screen--md screen--1bit',
    'gray': 'og screen--md screen--2bit',
    'x': 'v2 screen--lg screen--4bit',
}


def serve(route):
    name = route.request.url.split('/')[-1]
    if name and (assets / name).is_file():
        route.fulfill(path=assets / name)
    else:
        route.abort()


def document(path, classes):
    return ('<!doctype html><link rel="stylesheet" href="https://trmnl.com/plugins.css">'
            '<body class="trmnl"><div class="screen screen--no-bleed screen--' + classes +
            '"><div class="view view--full">' + path.read_text() + '</div></div></body>')


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page(java_script_enabled=False, viewport={'width': 1100, 'height': 820})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('**/*', serve)
    for panel, classes in panels.items():
        for path in sorted(fixtures.glob('*.html')):
            # Parse the HTML as delivered, with no opportunity for JS to repair it.
            page.set_content(document(path, classes))
            assert not errors, (panel, path.name, errors)
            # Exercise the platform's layout and utilities on the actual first frame.
            assert page.locator('.view > .layout').count() == page.locator('.layout').count() == 1
            board = page.locator('.fr-board')
            assert board.locator('.fr-page.flex.flex--col').evaluate(
                "n=>getComputedStyle(n).display==='flex' && getComputedStyle(n).flexDirection==='column'")
            assert board.locator('.fr-head,.fr-body,.fr-qr,.fr-riders,.fr-up').evaluate_all(
                "ns=>ns.every(n=>n.classList.contains('flex') && getComputedStyle(n).display==='flex')")
            if path.stem == 'route':
                assert board.locator('.fr-notes.grid.grid--cols-3').evaluate(
                    "n=>getComputedStyle(n).gridTemplateColumns.split(' ').length===3")
            assert board.evaluate("""node=>{
                const bounds=node.parentNode.getBoundingClientRect()
                return [...node.querySelectorAll('svg, img, text, .fr-qr')].every(e=>{
                    const r=e.getBoundingClientRect()
                    return r.x>=bounds.x-2 && r.y>=bounds.y-2 &&
                        r.right<=bounds.right+2 && r.bottom<=bounds.bottom+2
                })
            }"""), (panel, path.name, 'overflow')
            visible = board.text_content()
            assert visible.strip()
            if path.stem in ('route','berlin-link','timed-route','tour','stage20'):
                assert board.locator('.fr-profile').count() == 1
                assert board.locator('.fr-head .fr-clip').evaluate_all(
                    'nodes=>nodes.every(n=>n.scrollWidth<=n.clientWidth+1)'), (panel,path.name,'clipped title')
            codes = board.locator('img').count()
            if path.stem in ('route', 'berlin-link', 'timed-route'):
                for label in ('Troisvilles à Inchy', 'Arenberg', 'Mons-en-Pévèle',
                              "Carrefour de l'Arbre", '54.7 km', '162.5 km to go', '258.3 km'):
                    assert label in visible, (panel, path.name, label)
                assert codes == int(path.stem == 'timed-route')
                assert ('FINISHED' if codes else '10:50') in visible
                assert 'PODIUM' not in visible
            elif path.stem == 'pair':
                assert codes == 2 and 'PODIUM' not in visible
            elif path.stem == 'finish':
                assert not codes and 'FINAL PODIUM' in visible
            elif path.stem == 'tour':
                assert 'STANDINGS THROUGH STAGE 18' in visible and 'Col du Noyer' in visible
                assert 'Standings hidden' in visible and codes == 1
            png = page.locator('.screen').screenshot(path=fixtures / f'{panel}-{path.stem}.png')
            image = Image.open(BytesIO(png)).convert('L')
            bright = sum(image.histogram()[160:])
            assert bright > image.width * image.height * .005, (panel, path.name, 'blank frame')
        print(panel, 'passed with JavaScript disabled')
    # Exercise the padded X viewport and a renderer that blocks data-URI fonts.
    replay = document(fixtures / 'route.html', panels['x']).replace('screen--no-bleed ', '')
    for blocked in (False, True):
        # Isolate the browser font cache between these cases.
        preview = browser.new_page(java_script_enabled=False)
        preview.route('**/*', serve)
        content = replay
        if blocked:
            content = replay.replace('<link rel=',
                '<meta http-equiv="Content-Security-Policy" content="font-src https://trmnl.com"><link rel=')
        preview.set_content(content)
        preview.evaluate('document.fonts.ready.then(()=>true)')
        fonts = preview.evaluate("""[...document.fonts].filter(f=>['Race','Barlow'].includes(f.family))
                              .map(f=>f.status)""")
        assert fonts == (['error'] if blocked else ['loaded']) * 2, fonts
        assert preview.locator('.fr-profile').is_visible()
        assert preview.locator('.fr-title').evaluate('n=>n.scrollWidth<=n.clientWidth+1')
        assert preview.locator('.fr-notes b').count() == 3
        assert '54.7 km' in preview.locator('.fr-stats').inner_text()
        preview.close()
    # Optional clock conversion must work in the normal parsing path too.
    clock = browser.new_page()
    clock.route('**/*', serve)
    clock.on('pageerror', lambda e: errors.append(str(e)))
    html = document(fixtures / 'route.html', panels['og'])
    clock.set_content(html.replace('Europe/Vienna', 'America/New_York'))
    assert clock.locator('.fr-clock [data-fr-time]').inner_text() == '04:50'
    assert clock.locator('.fr-profile').is_visible()
    assert not errors, errors
    browser.close()
