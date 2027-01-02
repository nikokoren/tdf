"""Turn published Cyclingstage tracks into the small route data the recipe stores.

Run by the "Route files" workflow. Prints one JSON line per race, downloads nothing else
and writes nowhere. Each race lists candidate addresses, because the file names vary.
"""
import json
import sys
from lxml import etree

from sources import finale, get, profile, route

CDN='https://cdn.cyclingstage.com/images/'
# (race, category, distance in km, candidates)
RACES={'2026':[
    ('Omloop Nieuwsblad','men',207.2,['omloop-het-nieuwsblad/2026/route.gpx']),
    ('Omloop Nieuwsblad','women',137.6,['omloop-het-nieuwsblad/2026/route-women.gpx']),
    ('Strade Bianche','men',201,['strade-bianche/2026/route.gpx']),
    ('Strade Bianche','women',131,['strade-bianche/2026/route-women.gpx']),
    ('Milano-Sanremo','men',298,['milan-san-remo/2026/route.gpx']),
    ('Milano-Sanremo Donne','women',156,['milano-san-remo-donne/2026/route.gpx','milan-san-remo/2026/route-women.gpx']),
]}


def collect(year):
    for name,category,km,candidates in RACES[year]:
        row=dict(race=name,category=category,km=km)
        for path in candidates:
            try:
                raw=get(CDN+path)
                distances,heights,_=route(raw) if raw else ([],[],[])
            except (ValueError,etree.XMLSyntaxError,TypeError):
                continue
            if not distances:
                continue
            total=distances[-1]
            row.update(file=path,track_km=round(total,1),fits=bool(route(raw,km)[0]))
            if row['fits']:
                # Height every 100 metres, for checking published climbs against the road.
                fine,n=[],0
                for step in range(int(total*10)+1):
                    while n<len(distances)-1 and distances[n]<step/10:
                        n+=1
                    fine.append(heights[n])
                row.update(elevation_m=profile(raw,km),finale=finale(raw,km),fine=fine)
            break
        yield row


if __name__=='__main__':
    for row in collect(sys.argv[1]):
        print('ROUTE '+json.dumps(row,separators=(',',':'),ensure_ascii=False))
