"""Common offline HTML packaging for the simulator and design review."""
import base64
import json
from pathlib import Path

here = Path(__file__).resolve().parent


def bundle(template, output, data, **extra):
    def read(name):
        return (here / name).read_text()

    def font(name):
        return base64.b64encode((here / name).read_bytes()).decode()

    values = dict(
        COMMON=read('brand.js').replace('export function', 'function') + read('race-art.js').replace('export function', 'function') + read('common.js'),
        SCREENS=read('screens.css'),
        DISPLAYS='\n'.join(read(name).replace('export function', 'function')
                           for name in ('phone.js', 'standings.js', 'race-order.js', 'heading.js', 'displays.js')),
        BARLOW=font('barlow.ttf'), FONT=font('display.ttf'),
        LICENSE=read('OFL.txt')+read('Barlow-OFL.txt'),
        QR=read('../node_modules/qrcode-generator/dist/qrcode.js'),
        DATA=json.dumps(data,ensure_ascii=False,separators=(',',':')).replace('<',r'\u003c'),
    )
    source=read(template)
    for key,value in {**extra,**values}.items():
        source=source.replace('%%'+key+'%%',value)
    output.write_text(source)
