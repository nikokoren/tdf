"""Check the offline design review in Chromium, including sharing across browsers."""
import json
from pathlib import Path
import shutil
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

BUNDLE = Path(__file__).resolve().parents[1] / 'Flamme-Rouge-review.html'


def load(browser, path, errors):
    page = browser.new_page(viewport={'width': 1440, 'height': 940})
    page.set_default_timeout(5000)
    page.on('pageerror', lambda e: errors.append(str(e)))
    # Serve exactly one document from disk in an isolated browser context.
    url = 'https://review.test/'
    page.route(url, lambda route: route.fulfill(path=path, content_type='text/html'))
    page.on('request', lambda r: errors.append(r.url) if r.url != url else None)
    page.goto(url)
    page.wait_for_selector('.card')
    assert page.title().startswith('Flamme Rouge')
    assert page.locator('#logo svg[aria-label="Flamme Rouge"]').is_visible()
    return page


def download(page, action, folder):
    with page.expect_download() as downloaded:
        page.click(f'#sharing [data-action={action}]')
    file = folder / downloaded.value.suggested_filename
    downloaded.value.save_as(file)
    return file


def check(browser, folder):
    errors = []
    page = load(browser, BUNDLE, errors)
    assert page.evaluate('byId.size===cases.length&&cases.every(c=>!c.options||byId.has(c.example))')
    assert page.locator('.mobile svg[aria-label="Flamme Rouge"]').count() == 3
    assert page.locator('.card').count() == 100
    assert page.locator('.card .setting').count() == 18
    assert page.evaluate("""[...document.querySelectorAll('.mobile>div')].every(
        el=>el.scrollHeight===el.clientHeight)""")
    for panel in ['bw', 'og', 'x', 'color']:
        page.select_option('#device', panel)
        assert page.locator('.screen').count() == 82
        assert page.evaluate("""[...document.querySelectorAll('.screen')].every(
            el=>!/(NaN|undefined)/.test(el.outerHTML))""")
        assert 'STAGE 18' in page.inner_text('#card-day-protected .screen')
        assert 'STAGE 19' in page.inner_text('#card-spoilers-carry .screen')
        assert 'Serra' not in page.inner_text('#card-spoilers-midnight .screen')
        assert 'Serra' not in page.inner_text('#card-spoilers-unseen .screen')
        assert page.locator('#card-spoilers-waiting .reveal').count() == 1
        assert page.locator('#card-spoilers-elapsed .reveal').count() == 0
        assert page.locator('#card-split-both .reveal').count() == 2
        assert page.locator('#card-priority-protected .reveal').count() == 2
        assert page.locator('#card-split-mixed .reveal').count() == 1
        assert 'Vosper' not in page.inner_text('#card-split-mixed .screen')
        assert 'Serra' in page.inner_text('#card-split-mixed .screen')
        cx = page.inner_text('#card-cx-season .screen')
        assert all(label in cx for label in ('RACE PODIUM', 'WORLD CUP STANDINGS', 'NEXT WORLD CUP',
                                              'ANTWERPEN', '13:40', 'SAT 19 DEC'))
        assert 'RESULTS THROUGH' not in cx and '15:10' not in cx
        assert 'NEXT' not in page.inner_text('#card-cx-regional .screen')
        for key in ['cx-one','cx-venue','cx-revealed','cx-next','priority-keep']:
            assert 'ANTWERPEN' not in page.inner_text(f'#card-{key} .screen')
        for key in ['cx-one','cx-revealed']:
            first, second = page.locator(f'#card-{key} .pair').all()
            assert 'FINISHED' in first.inner_text() and 'STATUS' not in first.inner_text()
            assert '15:10' in second.inner_text() and 'FINISHED' not in second.inner_text()
        assert 'BARI, ITALY' in page.inner_text('#card-priority-four .screen')
        assert 'ROUND 3 OF 12' in page.inner_text('#card-priority-keep .screen')
        assert page.locator('#card-priority-keep .rotation').get_attribute('aria-label')=='Race 1 of 2'
        assert page.locator('#card-priority-rotate .rotation rect[rx]').last.get_attribute('width')=='28'
        assert page.locator('#card-priority-pin .rotation').count()==0
        assert 'Standings unavailable' in page.inner_text('#card-gaps-leader .screen')
        assert 'Standings hidden' in page.inner_text('#card-spoilers-older .screen')
        assert 'STAGE 17' not in page.inner_text('#card-spoilers-older .screen')
        rest = page.locator('#card-road-rest .screen text').all_text_contents()
        assert 'REST DAY' in rest and 'MEN' not in rest and 'PRE-STAGE' not in ' '.join(rest)
        assert 'ROUND 3 OF 12' in cx and 'CYCLOCROSS' not in cx and 'WOMEN' not in cx
        for key in ['split-stages', 'priority-gc']:
            labels = page.locator(f'#card-{key} .screen text').all_text_contents()
            assert 'STAGE 8' in labels and 'STAGE 7' in labels and 'MEN' not in labels
        roubaix = page.locator('#card-split-timer .screen text').all_text_contents()
        assert 'MEN' in roubaix and 'WOMEN' in roubaix and 'STAGE' not in ' '.join(roubaix)
        assert 'MEN' not in page.locator('#card-classic-men .screen text').all_text_contents()
        assert 'Awaiting results' in page.inner_text('#card-gaps-late .screen')
        assert 'Route profile unavailable' in page.inner_text('#card-gaps-map .screen')
        assert 'MOUNTAINS' in page.inner_text('#card-devices-x .screen')
        assert page.evaluate('''[...document.querySelectorAll(".screen .reveal")].every(el=>{
          const qr=el.querySelector('svg').getBoundingClientRect()
          const label=el.querySelector('span').getBoundingClientRect()
          const parent=el.parentNode.getBoundingClientRect()
          return qr.bottom<=label.top+0.1&&label.bottom<=parent.bottom+0.1&&qr.top>=parent.top-0.1
        })''')
        assert 'ANTWERPEN' in page.inner_text('#card-priority-rotate .lead')
        assert 'GLASGOW' in page.inner_text('#card-priority-keep .lead')
        assert 'WOMEN' in page.inner_text('#card-priority-keep .runner')
        assert 'MEN' in page.locator('#card-priority-rotate .runner text').all_text_contents()
        assert page.locator('#card-priority-four .pair').count() == 2

    page.select_option('#filter', 'headers')
    assert page.locator('.card').count() == 12
    page.select_option('#filter', 'updates')
    assert page.locator('.card').count() == 32
    page.select_option('#filter', 'cxChanges')
    assert page.locator('.card').count() == 6
    page.select_option('#filter', 'all')
    page.click('#card-day-morning .art')
    page.select_option('#panel', 'x')
    page.wait_for_function("document.querySelector('#preview .art').offsetHeight===600")
    page.click('#preview .art', position={'x': 200, 'y': 240})
    page.fill('#author', 'Alice')
    page.fill('#message', 'Climb label')
    page.click('#composer [data-action=logic]')
    assert not page.input_value('#message')
    page.fill('#message', 'Pending rule')
    page.click('#composer [data-action=layout]')
    assert page.input_value('#message') == 'Climb label'
    page.click('#post')
    assert page.locator('#preview .pin:not(.temp)').count() == 1
    x, y = page.evaluate('state.threads[0].point')
    assert abs(x-.25) < .002 and abs(y-.4) < .002
    page.click('[data-op=Edit]')
    page.fill('#message', 'Make the climb label bigger')
    page.click('#post')
    page.click('[data-op=Reply]')
    page.fill('#message', 'Agreed')
    page.press('#message', 'Control+Enter')
    assert page.inner_text('.reply p') == 'Agreed'
    page.click('[data-op=Resolve]')
    assert page.inner_text('#openCount') == '0'
    page.click('[data-op=Reopen]')
    page.click('#inspector .doneBtn')
    page.click('#inspector [data-action=close]')
    page.reload()
    page.wait_for_selector('.card')
    assert page.inner_text('#openCount') == '1'
    page.select_option('#device', 'x')
    assert page.locator('#card-day-morning .pin').is_visible()
    page.uncheck('#showPins')
    assert not page.locator('#card-day-morning .pin').is_visible()
    page.check('#showPins')
    page.select_option('#device', 'color')
    page.click('#activity')
    page.click('.inboxRow')
    assert page.input_value('#panel') == 'x'
    assert page.locator('#preview .pin.focused').count() == 1
    page.click('#composer [data-action=logic]')
    assert page.input_value('#message') == 'Pending rule'
    page.click('#inspector [data-action=close]')
    page.click('#card-day-protected [data-action=logic]')
    note = 'After first publication? </script><img src=x>'
    page.fill('#message', note)
    page.click('#post')
    page.click('#inspector [data-action=close]')
    page.click('#card-settings-delay [data-option="1"]')
    page.fill('#message', 'Use this delay')
    page.click('#post')
    page.click('#inspector [data-action=close]')
    page.select_option('#filter', 'open')
    assert page.locator('.card').count() == 3
    page.click('#share')
    feedback = download(page, 'json', folder)
    notes = download(page, 'text', folder)
    annotated = download(page, 'copy', folder)
    state = json.loads(feedback.read_text())
    assert state['threads'][1]['kind'] == 'logic'
    assert state['threads'][2]['part'] == '3 hours'
    assert state['marks']['day-morning']['done']
    assert 'Pending rule' not in annotated.read_text()
    assert 'Agreed' in notes.read_text()
    shared = load(browser, annotated, errors)
    assert state.pop('context')['day-protected']['title'] == 'Finished, still hidden'
    assert shared.evaluate('state') == state
    assert not shared.locator('img').count()
    shared.click('#card-day-morning [data-action=thread]')
    assert shared.input_value('#panel') == 'x'
    assert shared.evaluate('state.threads[0].point') == [x, y]
    shared.fill('#author', 'Bob')
    shared.fill('#message', 'Second reply')
    shared.click('#post')
    shared.click('#inspector [data-action=close]')
    shared.click('#share')
    returned = download(shared, 'json', folder)
    for _ in range(2):
        page.evaluate("document.getElementById('shareMessage').textContent=''")
        page.set_input_files('#importer', returned)
        page.wait_for_function("document.getElementById('shareMessage').textContent.startsWith('Merged')")
    assert page.evaluate('state.threads[0].replies.length') == 2
    assert page.evaluate('state.threads.length') == 3
    page.set_input_files('#importer', notes)
    page.wait_for_function("document.getElementById('shareMessage').textContent.startsWith('Choose')")
    assert page.evaluate('state.threads.length') == 3
    page.click('#sharing [data-action=close]')
    page.set_viewport_size({'width': 390, 'height': 860})
    page.select_option('#mobileNav', 'phone')
    assert page.evaluate('document.body.scrollWidth <= innerWidth')
    page.click('#card-phone-success .art')
    assert page.evaluate('inspectBox.scrollWidth === inspectBox.clientWidth')
    assert not errors, errors


if __name__ == '__main__':
    with TemporaryDirectory() as folder, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        check(browser, Path(folder))
        browser.close()
    print('Design review browser checks passed')
