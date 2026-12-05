"""
Genera public/data/sky.json (estrellas, líneas y nombres de constelaciones)
a partir de los datos del proyecto d3-celestial (licencia BSD-3-Clause,
https://github.com/ofrohn/d3-celestial), que a su vez proceden del catálogo
Hipparcos y de la IAU.

Uso:
    npm pack d3-celestial@0.7.35 && tar xzf d3-celestial-0.7.35.tgz
    python3 -I scripts/build-sky-data.py package/data public/data/sky.json
"""
import json
import sys

src, out = sys.argv[1], sys.argv[2]
load = lambda name: json.load(open(f"{src}/{name}", encoding="utf-8"))

stars = load("stars.6.json")["features"]
names = load("starnames.json")
cons = load("constellations.json")["features"]
lines = load("constellations.lines.json")["features"]

ra360 = lambda lon: round(lon % 360, 3)

# Estrellas hasta magnitud 6 (límite a simple vista), ordenadas de más a menos brillante
stars.sort(key=lambda f: f["properties"]["mag"])
flat, named = [], []
for i, f in enumerate(stars):
    lon, lat = f["geometry"]["coordinates"]
    p = f["properties"]
    try:
        bv = round(float(p.get("bv") or 0.6), 2)
    except ValueError:
        bv = 0.6
    flat += [ra360(lon), round(lat, 3), round(p["mag"], 2), bv]
    n = names.get(str(f["id"]), {})
    if n.get("name") and p["mag"] < 3.5:
        named.append([i, n.get("es") or n["name"], n["name"]])

out_lines = [[v for pt in seg for v in (ra360(pt[0]), round(pt[1], 3))]
             for f in lines for seg in f["geometry"]["coordinates"]]

out_cons = []
for f in cons:
    p = f["properties"]
    lon, lat = f["geometry"]["coordinates"]
    out_cons.append([f["id"], ra360(lon), round(lat, 2), p.get("es") or p["name"], p.get("en") or p["name"], int(p.get("rank", 3))])

data = {
    "_fuente": "d3-celestial (BSD-3-Clause) · Hipparcos · IAU. Generado con scripts/build-sky-data.py",
    "stars": flat,
    "names": named,
    "lines": out_lines,
    "cons": out_cons,
}
with open(out, "w", encoding="utf-8") as fh:
    json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
print(f"{len(stars)} estrellas, {len(named)} con nombre, {len(out_lines)} líneas, {len(out_cons)} constelaciones")
