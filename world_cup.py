"""Read the organizer's elite results. Bind changing rankings to a dated PDF."""
from datetime import date
from functools import lru_cache
import re
import subprocess
import unicodedata
from race_sources import fetch, page, text

BASE = 'https://www.ucicyclocrossworldcup.com'
ELITE = {'women': 'Women Elite', 'men': 'Men Elite'}


def norm(value):
    return ''.join(c for c in unicodedata.normalize('NFKD', value.casefold()) if c.isalpha())


def top(block, category):
    box, = [b for b in block.xpath('.//div[@class="ranking-top-3"]')
            if text(b.find('h3')).rstrip(': ') == ELITE[category]]
    rows = []
    for i, li in enumerate(box.xpath('./ol/li'), 1):
        rider, score = map(text, li.xpath('./p'))
        name = re.fullmatch(rf'{i}\. (.+) \([A-Za-z]{{3}}\)', rider)[1]
        rows.append((name, score))
    if len(rows) != 3 or len({norm(r[0]) for r in rows}) != 3:
        raise ValueError('incomplete')
    return rows, box


@lru_cache
def results():
    return page(BASE + '/en/results')


def podium(day, venue, category):
    stamp = date.fromisoformat(day).strftime('%d/%m/%y')
    block, = [p for p in results().xpath('//div[contains(@class,"accordion--uitslagen |")]')
              if p.xpath('.//p[@class="accordion--uitslagen-date"]/text()') == [stamp]
              and norm(text(p.xpath('.//p[@class="accordion--uitslagen-location"]')[0])) == norm(venue)]
    rows, box = top(block, category)
    if not re.fullmatch(r'\d+:\d\d:\d\d', rows[0][1]) or not box.xpath('./a[contains(@href,".pdf")]'):
        raise ValueError('pending')
    return [name for name, _ in rows]


@lru_cache
def standings():
    return page(BASE + '/en/ranking')


@lru_cache
def ranking(day, category):
    when = date.fromisoformat(day)
    year = when.year - (when.month < 7)
    block, = standings().xpath(f'//div[@data-year="{year}-{year+1}"]')
    rows, box = top(block, category)
    url, = box.xpath('./a/@href')
    if not re.fullmatch(re.escape(BASE) + r'/storage/rankings/file_results/\d+/\d+\.pdf(?:\?t=\d+)?', url):
        raise ValueError('unknown document')
    raw = fetch(url)
    pdf = subprocess.run(['pdftotext','-layout','-f','1','-l','1','-','-'], input=raw,
                         capture_output=True, timeout=10, check=True).stdout.decode()
    header = ' '.join(pdf.splitlines()[0].split())
    expected = when.strftime('%a %d %b %Y').upper() + ' ' + ELITE[category]
    if header not in (expected, expected.replace(' 0',' ')) or 'Individual Standings' not in pdf:
        raise ValueError('different round')
    table = []
    for i, (name, _) in enumerate(rows, 1):
        line, = re.findall(rf'^ *{i}\. +(.+?) *$', pdf, re.M)
        # The HTML has contained transposed digits. Use the dated document
        # only if its total also agrees with the individual rounds.
        total = int(line.split()[-1])
        scores = re.findall(r' (\d+) +\(\d+\)', line)
        if sum(map(int, scores)) != total or not all(norm(n) in norm(line) for n in name.split()):
            raise ValueError('ranking changed')
        table.append([name, total])
    return table


if __name__ == '__main__':
    from race_sources import check
    ok = True
    for category in ELITE:
        for day, venue in [('2026-12-19', 'Antwerpen'), ('2026-12-20', 'Koksijde')]:
            ok &= check('Organizer '+venue+' '+category, lambda: podium(day, venue, category))
        for day in ('2026-12-19', '2026-12-20'):
            if check('Dated ranking '+day+' '+category, lambda: ranking(day, category)):
                break
    raise SystemExit(0 if ok else 1)
