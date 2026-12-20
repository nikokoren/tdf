"""Public source probes and CX adapter. Never log response bodies or names."""
import json
import re
import subprocess
import time
from urllib.parse import urljoin
from lxml import html, etree
from sources import ranked, text, CX, CS, profile


def fetch(url):
    p = subprocess.run(['curl', '-q', '-s', '--max-time', '18', '--max-filesize', '8000000',
                        '-A', 'FlammeRouge/0.1 (https://github.com/nikokoren/tdf; personal race calendar)',
                        '-w', '%{http_code}', url], capture_output=True)
    if p.returncode:
        raise ValueError('network')
    if p.stdout[-3:] != b'200':
        raise ValueError('http_' + p.stdout[-3:].decode())
    return p.stdout[:-3]


def page(url):
    return html.fromstring(fetch(url), parser=html.HTMLParser(encoding='utf-8'))


def podium(source):
    doc = page(CX + 'race/' + source + '/')
    names = []
    for i, row in enumerate(doc.xpath('//tr[@data-rider]')[:3], 1):
        if text(row.xpath('./td[contains(@class,"res_position")]')[0]) != str(i):
            raise ValueError('rank')
        names.append(text(row.xpath('.//a[@class="rurl"]')[0]))
    if len(set(names)) != 3 or not all(names):
        raise ValueError('pending')
    return names


def cup(category, day):
    year = int(day[:4]) - int(day[5:7] < '07')
    code = {'men': 'ME', 'women': 'WE'}[category]
    doc = page(CX + f'standings/uci-world-cup/{year}-{year+1}/{code}/')
    latest = [a.get('href') for a in doc.xpath('//main//a') if text(a) == 'Results'][-1]
    source = re.fullmatch('/race/([0-9]+)/', latest)[1]
    rows = []
    for i, row in enumerate(doc.xpath('//*[@class="cx-stnd-row"]')[:3], 1):
        rank, name, points = [text(row.xpath(f'.//*[@class="cx-stnd-{key}"]')[0])
                              for key in ('pos', 'rider', 'pts')]
        if rank != str(i) or not name or not points.isdecimal():
            raise ValueError('cup')
        rows.append([name, int(points)])
    if len(rows) != 3:
        raise ValueError('cup')
    return source, rows


def road(key):
    doc = page(CS + key + '-2026/')
    path = next(h for h in doc.xpath('//a/@href') if '/results-' in h)
    url = urljoin(CS, path)
    return url.startswith(CS + key + '-2026/') and bool(next(ranked(page(url)), None))


def check(label, fn):
    try:
        ok = bool(fn())
        status = 'ok' if ok else 'unexpected data'
    except Exception as e:
        ok = False
        status = str(e) if re.fullmatch('http_[0-9]{3}|pending|network', str(e)) else 'parse failed'
    print(label, status, flush=True)
    time.sleep(1)
    return ok


if __name__ == '__main__':
    success = True
    for venue, first in [('Antwerp', 18677), ('Koksijde', 18683)]:
        for i, category in enumerate(('men', 'women')):
            success &= check(venue+' '+category, lambda: podium(str(first+i)))
    for category in ('men', 'women'):
        success &= check('Cup '+category, lambda: cup(category, '2026-12-20'))
    for key in ('paris-roubaix', 'paris-roubaix-femmes'):
        check(key, lambda: road(key))
    check('Tour results', lambda: page(CS+'tour-de-france-2026-results/').xpath('//a[contains(@href,"/stage-")]'))
    check('Wikidata', lambda: 'Q126721429' in json.loads(fetch(
        'https://www.wikidata.org/w/api.php?action=wbgetentities&ids=Q126721429&props=labels&languages=en&format=json'))['entities'])
    check('GPX', lambda: profile(fetch('https://cdn.cyclingstage.com/images/omloop-het-nieuwsblad/2026/route.gpx')))
    for site in ('paris-roubaix', 'paris-roubaix-femmes'):
        check('Official '+site, lambda: page(f'https://www.{site}.fr/en/stage-1').xpath('//h1'))
    raise SystemExit(0 if success else 1)
