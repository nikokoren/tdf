"""Build and query a schedule-only cycling feed. Python 3.11+ and curl."""
import argparse
from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo
import json
from pathlib import Path
import re
import subprocess
import sys

def fetch(url):
    return subprocess.check_output([
        "curl", "--fail", "--silent", "--show-error", "--location",
        "--proto", "=https", "--max-time", "25", url
    ]).decode()


def road(text):
    text = re.sub(r"\r?\n[ \t]", "", text)
    for block in text.split("BEGIN:VEVENT")[1:]:
        fields = {}
        for line in block.split("END:VEVENT")[0].splitlines():
            key, _, value = line.partition(":")
            fields[key.split(";")[0]] = value
        if fields.get("STATUS") == "CANCELLED":
            continue
        name = fields["SUMMARY"].replace(r"\,", ",")
        code = ""
        match = re.search(r"\s*\(([12]\.\w+)\)$", name)
        if match:
            name, code = name[:match.start()], match[1]
        start = date.fromisoformat(fields["DTSTART"])
        end = date.fromisoformat(fields["DTEND"]) - timedelta(days=1)
        if end < start:
            raise ValueError("Invalid all-day range")
        category = {"UWT": "men", "WWT": "women"}.get(code.split(".")[-1], "unknown")
        explicit = re.search(r"\b(women|men)[’']s\b", name, re.I)
        if category == "unknown" and explicit:
            category = explicit[1].lower()
        yield dict(id="road:" + fields["UID"], name=name, discipline="road",
                   category=category,
                   classification=code, start=str(start), end=str(end))


def cross(page, category):
    data = re.search(r"""<script[^>]+id=['"]cx-jsonld['"][^>]*>(.*?)</script>""", page, re.S)
    if not data or f"{category.title()} Elite</h1>" not in page:
        raise ValueError(f"Unexpected CX calendar for {category}")
    for item in json.loads(data[1])["@graph"]:
        if item["@type"] != "SportsEvent" or item.get("eventStatus", "").endswith("Cancelled"):
            continue
        day = date.fromisoformat(item["startDate"]).isoformat()
        slug = item["url"].rstrip("/").split("/")[-1]
        yield dict(id=f"cx:{slug}:{day}:{category}", name=item["name"],
                   discipline="cx", category=category, start=day, end=day)


def number_cup_rounds(races):
    """Count the published season calendar before filtering the user's races."""
    cup = sorted((r for r in races if r.get('classification') == 'CDM'), key=lambda r: r['start'])
    for number, race in enumerate(cup, 1):
        race.update(cup_round=number, cup_total=len(cup))


def refresh():
    index = fetch("https://inrng.com/calendar/")
    url = re.search(r'https://calendar\.google\.com/calendar/ical/[^"<> ]+?/public/basic\.ics', index)
    if not url:
        raise ValueError("INRNG calendar link missing")
    events = list(road(fetch(url[0])))
    if not events:
        raise ValueError("Empty road calendar")
    from sources import cross_calendar
    cx = fetch("https://cyclocross24.com/calendar/")
    season = re.search(r"Cyclocross Calendar (\d{4}-\d{4})", cx)[1]
    women = fetch(f"https://cyclocross24.com/calendar/{season}/WE/")
    for page, category in [(cx, "men"), (women, "women")]:
        races = list(cross_calendar(page, category))
        if not races:
            raise ValueError(f"Empty {category} CX calendar")
        number_cup_rounds(races)
        events.extend(races)
    if len({e["id"] for e in events}) != len(events):
        raise ValueError("Duplicate event ID")
    return sorted(events, key=lambda e: (e["start"], e["name"], e["id"]))


# Only convert venue times for editions with known start locations.
def race_zone(event,day):
    name = event['name']
    if event.get('discipline')=='cx' and '2026-11-27'<=day<='2027-01-31':
        zone = {
            'UCI World Cup Ostrava':'Europe/Prague', 'UCI World Cup Tabor':'Europe/Prague',
            'UCI World Cup Glasgow':'Europe/London', 'UCI World Cup Antwerpen':'Europe/Brussels',
            'UCI World Cup Koksijde':'Europe/Brussels', 'UCI World Cup Gavere':'Europe/Brussels',
            'UCI World Cup Namur':'Europe/Brussels', 'UCI World Cup Besançon':'Europe/Paris',
            'UCI World Cup Zonhoven':'Europe/Brussels', 'UCI World Cup Benidorm':'Europe/Madrid',
            'UCI World Cup Hamme':'Europe/Brussels', 'UCI World Cup Hoogerheide':'Europe/Amsterdam',
            'UCI World Championships Oostende':'Europe/Brussels',
        }.get(name)
        if zone:
            return zone
    if day[:4]!='2026':
        return None
    if name == 'Tour de France':
        return 'Europe/Madrid' if day <= '2026-07-06' else 'Europe/Paris'
    if name == 'Tour de France Femmes':
        return 'Europe/Zurich' if day <= '2026-08-03' else 'Europe/Paris'
    return {
        'Paris-Roubaix': 'Europe/Paris',
        'HG Cross Mol - Zilvermeercross': 'Europe/Brussels',
        'Japanese National Championships Watari': 'Asia/Tokyo',
        'Ciclocross Internacional Ciudad De Tarazona': 'Europe/Madrid',
        'CX La Montagnetta Bari': 'Europe/Rome',
    }.get(name)


def daily(events, day, discipline=None, category=None):
    rows = []
    for event in events:
        if discipline and event["discipline"] != discipline:
            continue
        if category and event["category"] != category:
            continue
        if event["start"] <= day <= event["end"]:
            # New provider fields stay private until reviewed for spoilers.
            allowed = ("id", "name", "discipline", "category", "classification", "start", "end", "cup_round", "cup_total")
            row = {key: event[key] for key in allowed if key in event}
            km = event.get("opening_day_km")
            if day == row["start"] and km is not None:
                row["distance_km"] = km
            detail = event.get("days", {}).get(day, {})
            for field in ("stage", "rest_day", "cancelled", "route", "terrain", "distance_km",
                          "elevation_m", "finale", "climbs", "start_local", "finish_local",
                          "departure", "arrival", "cobbles", "venue", "ascent_m"):
                if field in detail:
                    row[field] = detail[field]
            if row.get('start_local') and (zone := race_zone(row, day)):
                def instant(clock):
                    local = datetime.fromisoformat(day+'T'+clock).replace(tzinfo=ZoneInfo(zone))
                    return local.astimezone(timezone.utc).isoformat()
                row['start_day'] = day
                row['start_utc'] = instant(row['start_local'])
                if row.get('finish_local'):
                    row['finish_utc'] = instant(row['finish_local'])
                if row.get('cobbles'):
                    row['cobbles'] = [dict(c, window_utc=list(map(instant, c['window_local'])))
                                      if 'window_local' in c else c for c in row['cobbles']]
            rows.append(row)
    return {"date": day, "races": rows}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--date", type=date.fromisoformat)
    parser.add_argument("--discipline", choices=["road", "cx"])
    parser.add_argument("--category", choices=["women", "men", "unknown"])
    args = parser.parse_args()
    cache = Path("calendar.json")
    if args.refresh:
        subprocess.run([sys.executable, str(Path(__file__).with_name("pipeline.py"))],
                       stdout=sys.stderr, check=True)
    if not cache.exists():
        parser.error("Run with --refresh first")
    if args.date or not args.refresh:
        result = daily(json.loads(cache.read_text()), str(args.date or date.today()),
                       args.discipline, args.category)
        print(json.dumps(result, ensure_ascii=False, indent=2))
