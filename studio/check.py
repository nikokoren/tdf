"""Run browser checks on the bundled 2026 studio, optionally saving spoiler-safe previews."""
import argparse
import base64
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

BUNDLE = Path(__file__).resolve().parents[1] / 'Flamme-Rouge.html'
# Synthetic results for screenshots and regression checks only.
MORNING = """Podium
1. Yesterday 4:02:13
GC
1. Alex Morel
2. Luca Serra + 0:34
3. Jules Martin + 1:08"""
FINISH = """Podium
1. Luca Serra 3:29:15
2. Jules Martin + 0:12
3. Ben Vermeer + 0:19
GC
1. Luca Serra
2. Alex Morel + 0:11
3. Jules Martin + 0:46
Points
1. Ben Vermeer 284
Mountains
1. Jules Martin 97
Youth
1. Finn Keller 68:41:18"""
CLASSIC = """Podium
1. Ben Vermeer 5:32:18
2. Alex Morel + 0:08
3. Tom Silva + 0:11"""


def check(browser, output):
    page = browser.new_page(timezone_id='Europe/Paris', viewport={'width': 1360, 'height': 865})
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('https://studio.test/**', lambda route: route.fulfill(path=BUNDLE, content_type='text/html'))
    page.goto('https://studio.test/')
    page.set_default_timeout(5000)
    page.wait_for_selector('.mini')
    assert page.title().startswith('Flamme Rouge')
    assert page.locator('#logo svg[aria-label="Flamme Rouge"]').is_visible()
    page.evaluate("""([prior, final, classic])=>{
        for(const [date, text] of [['2026-07-23',prior],['2026-07-24',final]]){
          data[date].find(r=>r.name==='Tour de France').result=text
        }
        for(const r of data['2026-04-12'].filter(r=>r.name==='Paris-Roubaix')){
          r.result=r.category==='men'?classic:classic.replace('Ben Vermeer','Nora Klein')
        }
        render()
    }""", [MORNING, FINISH, CLASSIC])
    art = page.locator('#art .screen')
    scans = art.locator('.reveal')
    select = page.select_option

    def capture(name):
        if output:
            page.click('#preview')
            frame = page.locator('.frame')
            # Pin the frame to the pixel grid for reproducible e-ink levels.
            is_x = name.endswith('-x')
            session = page.context.new_cdp_session(page)
            session.send('Emulation.setDeviceMetricsOverride', {
                'width': 1360, 'height': 866, 'mobile': False, 'deviceScaleFactor': 1872 / 800 if is_x else 1})
            frame.evaluate('el=>Object.assign(el.style,{position:"fixed",top:"0",left:"0",margin:"0",outline:"none"})')
            bounds = frame.bounding_box()
            capture = session.send('Page.captureScreenshot', {
                'format': 'png', 'clip': {**bounds, 'scale': 1}})
            raw = base64.b64decode(capture['data'])
            expected = (1872,1404) if is_x else (800,480)
            assert (int.from_bytes(raw[16:20],'big'),int.from_bytes(raw[20:24],'big')) == expected
            (output / f'{name}.png').write_bytes(raw)
            session.send('Emulation.clearDeviceMetricsOverride')
            session.detach()
            page.click('#close')

    assert 'Morel' not in art.inner_text() and scans.count() == 1
    assert scans.get_attribute('data-day') == '2026-07-23'
    scans.click()
    assert 'Yesterday' in page.inner_text('#modal')
    page.click('#close')
    assert scans.count() == 0 and 'Alex Morel' in art.inner_text()
    page.click('#forget')
    assert scans.count() == 1 and 'Alex Morel' not in art.inner_text()
    assert page.evaluate("statusSlot({rest_day:true})") is None
    assert page.evaluate("statusSlot({})") == ['Local start','Time unknown']
    assert art.inner_text().count('ALPE D\'HUEZ') == 1
    if output:
        page.screenshot(path=output / 'Studio.png')
    capture('Roadbook')
    page.locator('.block').nth(4).drag_to(art)
    assert page.evaluate('s.layouts[0][1]') == 4
    page.click('#undo')
    assert page.evaluate('s.layouts[0][1]') == 3
    select('#mode', 'live')
    assert 'GC THROUGH STAGE 18' in art.inner_text()
    assert 'Alex Morel' in art.inner_text() and 'Yesterday' not in art.inner_text()
    capture('Morning')
    assert 'PRE-STAGE' in art.inner_text()
    assert '14:00' in art.inner_text()
    select('#zone','America/New_York')
    assert '08:00' in art.inner_text()
    select('#zone','device')
    assert '14:00' in art.inner_text()
    for profile in ('x','og','bw'):
        select('#panel', profile)
        capture('Morning-'+profile)
    select('#panel','color')
    select('#phase', '1')
    assert 'STAGE PODIUM' in art.inner_text() and '3:29:15' in art.inner_text()
    assert 'GENERAL CLASSIFICATION' in art.inner_text() and scans.count() == 0
    capture('Finish')
    assert 'FINISHED' in art.inner_text() and '14:00' not in art.inner_text()
    for profile in ('x','og','bw'):
        select('#panel',profile)
        capture('Finish-'+profile)
    select('#panel','color')
    select('#mode', 'timed')
    assert scans.count() == 1 and '3:29:15' not in art.inner_text()
    assert 'FINISHED' in art.inner_text() and 'START' in art.inner_text()
    select('#delay','3')
    assert scans.count()==1 and '3:29:15' not in art.inner_text()
    capture('Delayed')
    for profile in ('x','og','bw'):
        select('#panel',profile)
        capture('Delayed-'+profile)
    select('#panel','color')
    select('#phase', '2')
    assert scans.count() == 0 and '3:29:15' in art.inner_text()
    select('#mode', 'hidden')
    assert 'Morel' not in art.inner_text()
    assert scans.count()==1
    capture('Protected')
    page.click('#next')
    assert scans.count()==1 and 'Luca Serra' not in art.inner_text()
    assert scans.get_attribute('data-day') == '2026-07-24'
    assert 'FINISHED' not in art.inner_text() and '11:20' in art.inner_text()
    page.click('#prev')
    select('#phase','1')
    page.click('#preview')
    page.click('#modal .reveal')
    assert '3:29:15' in page.inner_text('#modal')
    page.click('#close')
    assert '3:29:15' in art.inner_text()
    page.click('#next')
    assert 'GC THROUGH STAGE 19' in art.inner_text()
    select('#phase', '1')
    assert 'STAGE PODIUM' not in art.inner_text()
    select('#scenario', '9')
    assert 'Arenberg' in art.inner_text()
    capture('One-day')
    select('#panel','bw')
    capture('One-day-bw')
    select('#panel','color')
    select('#phase','1')
    assert scans.count()==1
    select('#mode','live')
    assert 'FINAL PODIUM' in art.inner_text() and 'GENERAL CLASSIFICATION' not in art.inner_text()
    capture('One-day-finish')
    select('#mode','hidden')
    select('#scenario', '3')
    assert art.inner_text().count('PARIS-ROUBAIX') == 2
    assert '10:50' in art.inner_text() and '14:35' in art.inner_text()
    capture('Pair-start')
    select('#priority',index=2)
    assert page.evaluate('pageRaces()[0].category')=='women'
    capture('Priority')
    select('#zone','Asia/Tokyo')
    assert '21:35' in art.inner_text()
    select('#zone','device')
    phases = page.locator('#perRace select')
    phases.first.select_option('1')
    assert scans.count() == 1 and 'Vermeer' not in art.inner_text()
    phases.last.select_option('1')
    assert scans.count() == 2
    capture('Priority-locked')
    select('#priority','')
    capture('Two-races')
    scans.first.click()
    page.click('#close')
    assert scans.count() == 1 and 'Vermeer' in art.inner_text() and 'Klein' not in art.inner_text()
    capture('Split')
    for profile in ('x','og','bw'):
        select('#panel',profile)
        capture('Split-'+profile)
    select('#panel','color')
    page.click('#choose')
    page.locator('#options input').first.uncheck()
    page.click('#applyRaces')
    assert page.input_value('#phase') == '1' and scans.count() == 1
    select('#scenario', '5')
    assert page.evaluate("pageRaces().map(r=>r.category)") == ['women','men']
    assert page.evaluate('pinned()===null')
    assert page.evaluate("nextCrossRace(pageRaces()[0]).name")=='UCI World Cup Antwerpen'
    select('#scenario', '8')
    assert phases.count() == 4
    assert page.evaluate('pinned()===null && pageRaces().every(r=>r.classification==="CDM")')
    select('#priority',index=3)
    fixed=page.evaluate('pageRaces()[0].id')
    assert page.evaluate('pageCount()')==3
    page.click('#automatic button[data-key="2"]')
    assert page.evaluate('pageRaces()[0].id')==fixed
    select('#priority','')
    page.click('#choose')
    page.locator('#options .picker').filter(has_text='Glasgow').last.locator('input').uncheck()
    page.click('#applyRaces')
    assert phases.count() == 3
    assert page.evaluate("pinned().classification==='CDM' && pageCount()===2")
    auto_id=page.evaluate("pinned().id")
    page.click('#automatic button[data-key="1"]')
    assert page.evaluate('pageRaces()[0].id') == auto_id
    select('#priority','equal')
    assert page.evaluate('pinned()===null')
    page.clock.install()
    page.click('#preview')
    assert 'PAGE 1 OF 2' in page.inner_text('.frame')
    page.clock.fast_forward(12001)
    assert page.evaluate('s.page===1 && pageRaces().length===1')
    page.clock.fast_forward(12001)
    assert 'PAGE 1 OF 2' in page.inner_text('.frame')
    page.click('#close')
    page.click('#calendar')
    assert page.locator('#calendar-days button').count()==4
    if output:
        page.locator('#modal').screenshot(path=output / 'Calendar.png')
    select('#series','5')
    assert page.locator('#calendar-days button').count()==148
    select('#series','0')
    page.locator('#calendar-days button').first.click()
    assert page.evaluate('followToday().length')==3
    page.click('#choose')
    page.locator('#shortcuts input').first.check()
    page.locator('#shortcuts input').nth(1).check()
    page.fill('#findEvent','Roubaix')
    assert page.locator('#options .picker:visible').count() >= 2
    page.click('#applyRaces')
    assert page.evaluate('s.follow.length===new Set(s.follow).size')
    assert page.evaluate("['cx','road'].every(k=>days.some(d=>data[d].some(r=>r.discipline===k&&s.follow.includes(r.id))))")
    assert not errors, errors


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--screenshots', type=Path)
    folder = parser.parse_args().screenshots
    if folder:
        folder.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as playwright:
        chromium = playwright.chromium.launch(executable_path=shutil.which('chromium'))
        check(chromium, folder)
        chromium.close()
    print('Studio browser checks passed')
