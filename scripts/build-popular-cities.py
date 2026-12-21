"""Build app/data/popular-cities.json and app/data/city-names.json from GeoNames cities15000.txt.

popular-cities.json: the 12 largest cities per country, with coordinates.
city-names.json: every place over 15,000 people per country, names only, for the city search.

Keeps the largest cities in each country, skipping city districts (PPLX) and
places within 20 km of a larger city already kept, so a metro area such as
Istanbul isn't listed once per district.
"""
import json
import math
import sys

source, target = sys.argv[1], sys.argv[2]
PER_COUNTRY = 12
METRO_KM = 40


def km(a, b):
    lat1, lon1, lat2, lon2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(h))


by_country = {}
with open(source, encoding="utf-8") as handle:
    for line in handle:
        cols = line.rstrip("\n").split("\t")
        if len(cols) < 15 or cols[6] != "P" or cols[7] in ("PPLX", "PPLH", "PPLQ", "PPLW"):
            continue
        by_country.setdefault(cols[8].upper(), []).append({
            "name": cols[1],
            "latitude": round(float(cols[4]), 5),
            "longitude": round(float(cols[5]), 5),
            "population": int(cols[14] or 0),
            "capital": cols[7] == "PPLC",
        })

result = {}
for code, places in sorted(by_country.items()):
    places.sort(key=lambda p: -p["population"])
    kept = []
    for place in places:
        # Skip districts and suburbs: anything very close to a kept city, or a much smaller
        # place within commuting distance of one (Esenyurt next to Istanbul).
        def is_suburb(k):
            distance = km((place["latitude"], place["longitude"]), (k["latitude"], k["longitude"]))
            return distance < 10 or (distance < METRO_KM and place["population"] < k["population"] * 0.3)
        if any(is_suburb(k) for k in kept):
            continue
        if any(k["name"].lower() == place["name"].lower() for k in kept):
            continue
        kept.append(place)
        if len(kept) == PER_COUNTRY:
            break
    result[code] = [{"name": p["name"], "latitude": p["latitude"], "longitude": p["longitude"], "population": p["population"]} for p in kept]

names = {}
for code, places in sorted(by_country.items()):
    seen = {}
    for place in places:
        seen.setdefault(place["name"].lower(), place["name"])
    names[code] = sorted(seen.values())
names_target = target.replace("popular-cities.json", "city-names.json")
with open(names_target, "w", encoding="utf-8") as handle:
    json.dump(names, handle, ensure_ascii=False, separators=(",", ":"))
print("searchable names", sum(len(v) for v in names.values()))

with open(target, "w", encoding="utf-8") as handle:
    json.dump(result, handle, ensure_ascii=False, separators=(",", ":"))
print("countries", len(result), "cities", sum(len(v) for v in result.values()))
for code in ("TR", "IT", "AW", "US", "JP", "MA", "VA"):
    print(code, [p["name"] for p in result.get(code, [])])
