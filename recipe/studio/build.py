"""Build the offline editor from the same public fixture data and framework as the recipe."""
from pathlib import Path
import base64, gzip, hashlib, json, shutil, subprocess, sys
from playwright.sync_api import sync_playwright

here = Path(__file__).parent
cache = Path('.race-cache/layout-studio')
cache.mkdir(exist_ok=True,parents=True)
framework = Path('.race-cache/framework/plugins.css')
extract = (here/'extract.js').read_text()
signature = hashlib.sha256(framework.read_bytes()).hexdigest() + extract
wireframes = '--wireframes' in sys.argv
source = 'wireframes' if wireframes else 'presets'
groups = json.loads(subprocess.check_output(['node',here/(source+'.js')]))
panels = dict(color='og screen--md screen--color-full', og='og screen--md screen--2bit',
              mono='og screen--md screen--1bit', x='v2 screen--lg screen--4bit')
def pack(data):
    return base64.b64encode(data).decode('ascii')

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
    p=browser.new_page(viewport={'width':1900,'height':1420})
    p.route('**/*',lambda route:route.fulfill(path=framework) if route.request.url.endswith('/plugins.css') else route.abort())
    p.set_content('<!doctype html><link rel="stylesheet" href="https://trmnl.com/plugins.css"><body class="trmnl"><div><div class="view view--full"></div></div></body>')
    for group in groups:
        for state in group['states']:
            html=state.pop('html')
            for panel,classes in panels.items():
                stem=hashlib.sha256((signature+classes+html).encode()).hexdigest()
                saved=cache/(stem+'.json')
                if not saved.exists():
                    data=p.evaluate(extract,[classes,html])
                    assert data['height']==(600 if panel=='x' else 480)
                    assert data['items']
                    for layer in data['items']:
                        for key,value in layer.items():
                            if type(value)==float:
                                layer[key]=round(value,3)
                        if 'svg' in layer:
                            layer['src']='data:image/svg+xml;base64,'+pack(layer.pop('svg').encode())
                        if 'src' in layer:
                            assert layer['src'].startswith('data:image/svg+xml;base64,')
                    saved.write_text(json.dumps(data,ensure_ascii=False))
                state[panel]=json.loads(saved.read_text())
        print(group['id'],len(group['states']),flush=True)
    browser.close()

encoded=json.dumps(groups,ensure_ascii=False,separators=(',',':')).encode()
(cache/('wireframes.json' if wireframes else 'frames.json')).write_bytes(encoded)
if '--data' in sys.argv:
    sys.exit(0)
markup=(here/'editor.html').read_text()
for name,file in [('STYLE',here/'editor.css'),('SCRIPT',here/'editor.js'),('LOGO',Path('studio/flamme-rouge.svg')),('LICENSE',Path('studio/Barlow-OFL.txt'))]:
    markup=markup.replace('%%'+name+'%%',file.read_text())
markup=markup.replace('// INSERT_FEEDBACK',(here/'feedback.js').read_text())
for name in ['barlow','display']:
    markup=markup.replace('%%'+name.upper()+'%%',pack(Path('recipe/'+name+'.woff2').read_bytes()))
markup=markup.replace('%%DATA%%',pack(gzip.compress(encoded,compresslevel=5)))
if wireframes:
    markup=markup.replace('Layout studio','Wireframes')
args=[arg for arg in sys.argv[1:] if not arg.startswith('--')]
dest=Path(args[0]) if args else cache/('Flamme-Rouge-Wireframes.html' if wireframes else 'Flamme-Rouge-Layout-Studio.html')
dest.write_text(markup)
print(dest,len(markup),'characters')
