#!/usr/bin/env python3
"""Build public/data/rivers.js for the Rivers game.

Input: Natural Earth's 1:10m rivers (public domain), ne_10m_rivers_lake_centerlines.geojson from
https://github.com/nvkelso/natural-earth-vector/tree/master/geojson. It is not kept in the repo:

    python3 tools/build-rivers.py path/to/ne_10m_rivers_lake_centerlines.geojson > public/data/rivers.js

Natural Earth splits many rivers into sections under local names (the Yangtze is "Jinsha",
"Tongtian" and "Chang Jiang"), so each river below lists the sections it is made of. Two rivers
are missing or cut short in the data and are traced by hand through towns along their course,
so they are approximate: the Paraguay, and the St. Lawrence below Cornwall.
"""
import json
import math
import sys

# name, continent, Natural Earth sections (a name, or (name, rivernum) where the name is ambiguous),
# other accepted names. "X River" and "River X" are accepted for every name without listing them.
RIVERS = [
    # North America
    ('Mackenzie', 'North America', ['Mackenzie'], []),
    ('Yukon', 'North America', ['Yukon'], []),
    ('Columbia', 'North America', [('Columbia', 64)], []),  # rivernum 103 is the Snake, mislabelled
    ('Missouri', 'North America', ['Missouri'], []),
    ('Mississippi', 'North America', ['Mississippi'], []),
    ('Ohio', 'North America', ['Ohio'], []),
    ('Arkansas', 'North America', ['Arkansas'], []),
    ('Colorado', 'North America', [('Colorado', 163)], []),
    ('Rio Grande', 'North America', ['Rio Grande'], ['Río Bravo', 'Rio Bravo del Norte']),
    ('St. Lawrence', 'North America', ['St. Lawrence'], ['Saint-Laurent']),
    # South America
    ('Amazon', 'South America', ['Amazonas'], ['Amazonas']),
    ('Orinoco', 'South America', ['Orinoco'], []),
    ('São Francisco', 'South America', ['São  Francisco'], []),
    ('Paraná', 'South America', ['Paraná'], []),
    ('Paraguay', 'South America', [], ['Paraguai']),
    ('Uruguay', 'South America', ['Uruguay'], []),
    # Africa
    ('Nile', 'Africa', ['Nile', 'Rosetta Branch', 'Damietta Branch'], []),
    ('White Nile', 'Africa', ['El Bahr el Abyad', 'Bahr el Jebel', 'Albert Nile', 'Victoria Nile'], ['Bahr al Abyad']),
    ('Blue Nile', 'Africa', ['Abay', 'El Bahr el Azraq'], ['Abay', 'Abbay', 'Bahr al Azraq']),
    ('Niger', 'Africa', ['Niger'], []),
    ('Senegal', 'Africa', ['Sénégal'], []),
    ('Congo', 'Africa', ['Congo', 'Lualaba'], ['Zaire']),
    ('Zambezi', 'Africa', ['Zambezi'], ['Zambesi']),
    ('Limpopo', 'Africa', ['Limpopo'], []),
    ('Orange', 'Africa', ['Orange'], ['Gariep']),
    # Europe
    ('Thames', 'Europe', ['Thames'], []),
    ('Seine', 'Europe', ['Seine'], []),
    ('Loire', 'Europe', [('Loire', 178)], []),
    ('Rhine', 'Europe', ['Rhine', 'Rhein', 'Rhin'], ['Rhein', 'Rhin', 'Rijn']),
    ('Elbe', 'Europe', ['Elbe'], ['Labe']),
    ('Vistula', 'Europe', ['Vistula'], ['Wisła']),
    ('Danube', 'Europe', ['Danube', 'Donau'], ['Donau', 'Duna', 'Dunav', 'Dunărea']),
    ('Dnipro', 'Europe', ['Dnipro', 'Dnepre'], ['Dnieper', 'Dnepr']),
    ('Don', 'Europe', [('Don', 277)], []),
    ('Volga', 'Europe', ['Volga'], []),
    ('Ural', 'Europe', ['Ural'], ['Zhayyq']),
    # Asia
    ('Tigris', 'Asia', ['Tigris', 'Dicle'], ['Dicle', 'Dijla']),
    ('Euphrates', 'Asia', ['Euphrates', 'Firat', 'Al Furat'], ['Fırat', 'Al Furat']),
    ('Indus', 'Asia', ['Indus'], []),
    ('Ganges', 'Asia', ['Ganges'], ['Ganga']),
    ('Yarlung Tsangpo', 'Asia', ['Yarlung', 'Maquan'], ['Yarlung Zangbo', 'Tsangpo']),
    ('Brahmaputra', 'Asia', ['Brahmaputra', 'Dihang'], []),
    ('Irrawaddy', 'Asia', ['Ayeyarwady'], ['Ayeyarwady']),
    ('Mekong', 'Asia', ['Mekong', 'Lancang'], ['Lancang']),
    ('Yangtze', 'Asia', ['Yangtze', 'Chang Jiang', 'Jinsha', 'Tongtian'], ['Chang Jiang', 'Changjiang', 'Yangtse']),
    ('Huang He', 'Asia', ['Huang'], ['Yellow River', 'Yellow', 'Huang Ho', 'Huanghe']),
    ('Amur', 'Asia', ['Amur', 'Heilong Jiang'], ['Heilong Jiang', 'Heilongjiang']),
    ('Lena', 'Asia', ['Lena'], []),
    ('Yenisey', 'Asia', ['Yenisey', 'Verkhniy Yenisey'], ['Yenisei', 'Enisei']),
    ('Ob', 'Asia', [('Ob', 24), ('Ob', 114)], ['Obi']),
    ('Irtysh', 'Asia', ['Irtysh', 'Ertis', 'Ertix'], ['Ertis', 'Irtish']),
    # Oceania
    ('Murray', 'Oceania', ['Murray'], []),
    ('Darling', 'Oceania', ['Darling'], []),
]

# Traced by hand (lon, lat), through towns on the river.
HAND = {
    # Source in the Chapada dos Parecis, then Cáceres, Corumbá, Porto Murtinho, Concepción,
    # Asunción and Pilar, to where it joins the Paraná.
    'Paraguay': [[
        (-56.8, -14.5), (-57.2, -15.3), (-57.68, -16.07), (-57.75, -16.8), (-57.6, -17.6), (-57.55, -18.4),
        (-57.65, -19.0), (-57.85, -19.8), (-57.95, -20.6), (-57.88, -21.7), (-57.75, -22.4), (-57.43, -23.41),
        (-57.35, -24.2), (-57.65, -25.28), (-57.9, -25.9), (-58.3, -26.86), (-58.55, -27.28),
    ]],
    # From Lake Ontario at Kingston to Brockville (where the data starts), and from Cornwall (where
    # it stops) past Montreal, Trois-Rivières, Quebec City and Tadoussac to Pointe-des-Monts.
    'St. Lawrence': [
        [(-76.45, 44.2), (-76.1, 44.3), (-75.79, 44.5)],
        [(-74.71, 45.0), (-74.3, 45.2), (-73.95, 45.33), (-73.55, 45.5), (-73.3, 45.78), (-73.1, 46.05),
         (-72.55, 46.35), (-71.95, 46.55), (-71.21, 46.81), (-70.8, 47.0), (-70.2, 47.45), (-69.7, 48.13),
         (-68.6, 48.62), (-67.9, 48.95), (-67.37, 49.32)],
    ],
}

TOLERANCE = 0.01  # degrees (about 1 km): simplification keeps the shape at every zoom the game allows


def simplify(points, tol):
    """Douglas–Peucker."""
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = points[a], points[b]
        dx, dy = x2 - x1, y2 - y1
        L = math.hypot(dx, dy)
        best, bi = -1, -1
        for i in range(a + 1, b):
            x, y = points[i]
            d = abs(dy * x - dx * y + x2 * y1 - y2 * x1) / L if L else math.hypot(x - x1, y - y1)
            if d > best:
                best, bi = d, i
        if best > tol:
            keep[bi] = True
            stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(points, keep) if k]


def lines_of(geom):
    if not geom:
        return []
    return geom['coordinates'] if geom['type'] == 'MultiLineString' else [geom['coordinates']]


def length(line):
    return sum(math.hypot((x2 - x1) * math.cos(math.radians((y1 + y2) / 2)), y2 - y1)
               for (x1, y1), (x2, y2) in zip(line, line[1:]))


def midpoint(lines):
    """A point halfway along the longest line: where the river's name goes on the map."""
    line = max(lines, key=length)
    half, run = length(line) / 2, 0
    for (x1, y1), (x2, y2) in zip(line, line[1:]):
        seg = math.hypot((x2 - x1) * math.cos(math.radians((y1 + y2) / 2)), y2 - y1)
        if run + seg >= half:
            t = (half - run) / seg if seg else 0
            return [round(x1 + (x2 - x1) * t, 2), round(y1 + (y2 - y1) * t, 2)]
        run += seg
    return list(line[-1])


def main():
    features = json.load(open(sys.argv[1]))['features']
    out = []
    for name, cont, sections, alt in RIVERS:
        lines = []
        for sec in sections:
            want, num = (sec if isinstance(sec, tuple) else (sec, None))
            found = [f for f in features if f['properties'].get('name') == want and (num is None or f['properties'].get('rivernum') == num)]
            if not found:
                sys.exit(f'No section named {want!r} for {name}')
            for f in found:
                lines += lines_of(f['geometry'])
        lines += [list(map(list, l)) for l in HAND.get(name, [])]
        lines = [[[round(x, 2), round(y, 2)] for x, y in simplify([tuple(p[:2]) for p in l], TOLERANCE)] for l in lines if len(l) > 1]
        out.append({'name': name, 'cont': cont, 'alt': alt, 'll': midpoint(lines), 'lines': lines})
    print('// Rivers for the Rivers game: built by tools/build-rivers.py from Natural Earth 1:10m rivers')
    print('// (public domain). The Paraguay and part of the St. Lawrence are traced by hand (approximate).')
    print('// name: the answer; alt: other accepted names; ll: where the name goes on the map; lines: [lon, lat] paths.')
    print('window.RIVERS = [')
    for r in out:
        print('  ' + json.dumps(r, ensure_ascii=False, separators=(',', ':')) + ',')
    print('];')


main()
