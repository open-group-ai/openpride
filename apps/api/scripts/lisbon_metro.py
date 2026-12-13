"""Regenerate lisbonMetro.json from the reviewed GTFS archive. Never fetch or extract arbitrary archives.

Source https://dados.gov.pt/en/datasets/gtfs-do-metropolitano-de-lisboa
Metropolitano de Lisboa, EPE. CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
Derived station list only. Group platforms and intersect line service with the reviewed calendar.
Usage: python3 scripts/lisbon_metro.py /path/to/googletransit.zip > src/lib/lisbonMetro.json
"""
import csv
import hashlib
import io
import json
import sys
import zipfile
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlsplit

DIGEST = 'b96350e2f8a9445e31d26ebbd740d3d4ee99141035647fcd52b5a7d43c47f830'
START = '20260921'
END = '20261231'
DAYS = 'monday tuesday wednesday thursday friday saturday sunday'.split()
archive = Path(sys.argv[1])
if archive.stat().st_size > 16_000_000 or hashlib.sha256(archive.read_bytes()).hexdigest() != DIGEST:
    raise ValueError('Review the source, licence, service dates, exceptions and digest before updating')
feed = zipfile.ZipFile(archive)

def rows(name):
    with feed.open(name + '.txt') as f:
        yield from csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig', newline=''))

info = next(rows('feed_info'))
if info['feed_end_date'] != END or 'calendar_dates.txt' in feed.namelist():
    raise ValueError('Reconcile service exceptions and expiry')
calendar = {s['service_id']: {d for d in DAYS if s[d] == '1'} for s in rows('calendar')
            if s['start_date'] <= START and s['end_date'] >= END}
routes = {r['route_id']: r['route_long_name'] for r in rows('routes') if r['route_type'] == '1' and r['agency_id'] == 'ML'}
trips = {t['trip_id']: (routes[t['route_id']], calendar[t['service_id']]) for t in rows('trips')
         if t['service_id'] in calendar and t['route_id'] in routes}
stops = {s['stop_id']: s for s in rows('stops')}
coverage = defaultdict(lambda: defaultdict(set))
for stop in rows('stop_times'):
    if stop['trip_id'] not in trips:
        continue
    line, days = trips[stop['trip_id']]
    station = stops[stop['stop_id']]['parent_station'] or stop['stop_id']
    coverage[station][line].update(days)

stations = []
for station, lines in sorted(coverage.items()):
    stop = stops[station]
    daily = sorted(line for line, days in lines.items() if len(days) == 7)
    if not daily:
        continue
    lat, lon = float(stop['stop_lat']), float(stop['stop_lon'])
    url = urlsplit(stop['stop_url'])
    if not (38.6 < lat < 38.9 and -9.3 < lon < -9 and url.scheme == 'https' and url.netloc == 'www.metrolisboa.pt'):
        raise ValueError(station)
    stations.append(dict(name=stop['stop_name'], lat=lat, lon=lon, lines=daily, url=stop['stop_url']))
if len(stations) < 50 or len(routes) != 4:
    raise ValueError('Unexpected coverage')
print(json.dumps(dict(provider=info['feed_publisher_name'], version=info['feed_version'], start=START, end=END,
                      licence='CC BY 4.0', stations=stations), indent=2, ensure_ascii=False))
