"""Exercise the exported file, including persistence without a server or API."""
import json
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

source=Path(sys.argv[1]) if len(sys.argv)>1 else Path('.race-cache/layout-studio/Flamme-Rouge-Layout-Studio.html')
errors=[]
with sync_playwright() as pw, TemporaryDirectory() as temp:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    p=browser.new_page(viewport=dict(width=1420,height=900))
    p.set_default_timeout(4000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
    url='https://editor.test/'
    p.route('**/*',lambda route:route.fulfill(path=source,content_type='text/html') if route.request.url==url else route.abort())
    p.goto(url)
    p.wait_for_selector('#art text')
    p.evaluate('document.fonts.ready')
    def drag(selector,dx,dy):
        b=p.locator(selector).bounding_box()
        x,y=b['x']+b['width']/2,b['y']+b['height']/2
        p.mouse.move(x,y)
        p.mouse.down()
        p.mouse.move(x+dx,y+dy,steps=8)
        p.mouse.up()
    title='[data-id="Header/Headline/1"]'
    wireframes=p.locator('#states button').count()==1
    if wireframes:
        p.click('#states button')
        assert p.locator('#board .tile').count()==5
        p.locator('#board .tile').first.click()
        p.wait_for_selector('#board',state='hidden')
    original=p.locator(title).text_content()
    p.click('#snap')
    x0=float(p.input_value('#x'))
    drag(title,20,-7)
    assert float(p.input_value('#x'))-x0>12
    size=float(p.input_value('#size'))
    drag('[data-grip="1,1"]',40,8)
    assert float(p.input_value('#size'))>size+2
    p.dblclick(title)
    assert p.evaluate("document.activeElement.id")=='copy'
    p.keyboard.insert_text('ROUTE <A> → FINISH')
    p.click('#apply')
    p.click('#ok')
    p.click('[data-key="base-tables/"]' if wireframes else '#states button:nth-child(2)')
    assert float(p.input_value('#size'))>size+2
    assert p.locator(title).text_content()==original
    p.click('[data-key="base-overview/"]' if wireframes else '#states button:first-child')
    assert 'ROUTE <A>' in p.locator(title).text_content()
    p.click('#compare')
    assert p.locator(title).text_content()==original
    p.click('#compare')
    p.click('#blocks')
    x0=p.locator(title).bounding_box()['x']
    drag(title,24,0)
    assert p.locator(title).bounding_box()['x']>x0+14
    p.click('#undo')
    assert abs(p.locator(title).bounding_box()['x']-x0)<1
    p.click('#pointer')
    p.click('#addText');p.keyboard.insert_text('TV START')
    p.click('#addBox')
    p.click('#clone')
    p.keyboard.press('Delete')
    p.click('#notes')
    p.fill('#notes','Test note')
    with p.expect_download() as result:p.click('#export')
    target=Path(temp)/'draft.json'
    result.value.save_as(target)
    draft=json.loads(target.read_text())
    assert draft['edits']['base-overview/Baseline/OG' if wireframes else 'roadbook/Morning/OG']['note']=='Test note'
    assert 'data:image' not in target.read_text()
    p.reload()
    p.wait_for_selector('#art text')
    assert p.input_value('#notes')=='Test note'
    assert p.locator('text=TV START').count()>=1
    p.click('#reset');p.click('#ok')
    p.wait_for_function("() => !Object.keys(project[key].layers).length")
    assert p.locator(title).text_content()==original
    p.set_input_files('#file',target)
    p.click('#ok')
    p.wait_for_function("() => Object.keys(project[key].layers).length>0")
    assert 'ROUTE <A>' in p.locator(title).text_content()
    print('Drag, resize, text, blocks, apply, undo, reset, local save and import passed',flush=True)
    tested=p.evaluate('''() => {
      project={}
      let n=0
      for(const g of groups)for(const s of g.states)for(const p of ['color','og','mono','x']){
        navigate(g,s,p)
        if(art.children.length!==screen.items.length)throw Error(key)
        for(const i of layers){
          const b=bounds(i)
          if(!Number.isFinite(b.x+b.y+b.w+b.h)||!i.id)throw Error(key+' '+i.id)
        }
        n++
      }
      navigate(groups[0])
      return n
    }''')
    for w,h in [(1280,720),(1024,768),(390,820)]:
        p.set_viewport_size(dict(width=w,height=h))
        p.wait_for_timeout(200)
        assert p.evaluate('document.body.scrollWidth')<=w
    print(tested,'frames checked')
    assert not errors,errors[:5]
    browser.close()
