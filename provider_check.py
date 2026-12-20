"""Check public start-list discovery without copying entries or logging riders."""
from race_sources import page, text
import re
sites = {
    'Organizer Gavere':'https://www.ucicyclocrossworldcup.com/en/calendar/2026-2027/gavere-4',
    'UCI':'https://www.uci.org/',
    'Tissot':'https://www.tissottiming.com/2026/cxwc',
    'ChronoRace':'https://www.chronorace.be/',
    'FirstCycling':'https://firstcycling.com/race.php?r=8&y=2026&k=8',
    'ProCyclingStats':'https://www.procyclingstats.com/race/paris-roubaix/2026/startlist',
    'Official Roubaix':'https://www.paris-roubaix.fr/en/riders',
    'Tour':'https://www.letour.fr/en/riders'
}
for label,url in sites.items():
    try:
        doc = page(url)
        links = [a for a in doc.xpath('//a[@href]') if re.search('start.?list|entries|entry list',text(a),re.I)]
        riders = set(doc.xpath('//a[contains(@href,"/rider/") or contains(@href,"rider.php?r=")]/@href'))
        print(label,'HTML, entry links',len(links),'rider links',len(riders))
    except Exception as error:
        print(label,str(error) if re.fullmatch('http_[0-9]+',str(error)) else 'unavailable')
