#!/usr/bin/env python3
"""Build src/race/island-data.js from tools/data/phillip-island-source.json.

The source file holds the OpenStreetMap geometry of the Phillip Island Grand Prix Circuit (way 43598473)
with Copernicus GLO-90 elevations from Open-Meteo for each node and a 100 m terrain grid.
Run: python3 tools/build-phillip-island.py
"""
import bisect, json, math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = json.loads((ROOT / 'tools/data/phillip-island-source.json').read_text())
STEP = 6.0            # metres between resampled centreline points
MIN_RADIUS = 27.5     # centreline radius that keeps the 46 m road's inside edge from folding over
VERTICAL = 2.2        # relief exaggeration: real range is only ~26 m
START_FRACTION = 0.20  # where the start/finish line sits along the OSM direction of travel
lat0, lon0 = SRC['lat0'], SRC['lon0']
kx, ky = 111320 * math.cos(math.radians(lat0)), 110574

track = SRC['track'][:-1]
P = [((lon - lon0) * kx, -(lat - lat0) * ky) for lat, lon, _ in track]
E = [e for _, _, e in track]
N = len(P)
cum = [0.0]
for i in range(1, N + 1):
    cum.append(cum[-1] + math.dist(P[i - 1], P[i % N]))
LEN = cum[-1]
n = round(LEN / STEP)


def at(s):
    s %= LEN
    i = min(bisect.bisect_right(cum, s) - 1, N - 1)
    t = (s - cum[i]) / (cum[i + 1] - cum[i])
    a, b = P[i], P[(i + 1) % N]
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, E[i] + (E[(i + 1) % N] - E[i]) * t]


R = [at(i * LEN / n) for i in range(n)]


def gauss(values, sigma, axes):
    k = int(sigma * 3)
    w = [math.exp(-(j * j) / (2 * sigma * sigma)) for j in range(-k, k + 1)]
    total, m = sum(w), len(values)
    out = []
    for i in range(m):
        out.append([sum(w[j + k] * values[(i + j) % m][a] for j in range(-k, k + 1)) / total if a in axes else values[i][a] for a in range(3)])
    return out


def radii(points, win=4):
    m, out = len(points), []
    for i in range(m):
        a, b, c = points[(i - win) % m], points[i], points[(i + win) % m]
        ab, bc, ca = math.dist(a[:2], b[:2]), math.dist(b[:2], c[:2]), math.dist(c[:2], a[:2])
        area = abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2
        out.append(ab * bc * ca / (4 * area) if area > 1e-6 else 1e9)
    return out


# Light smoothing removes OSM node jitter; relief is smoothed much more because the DEM is 90 m resolution.
R = gauss(R, 1.2, (0, 1))
R = gauss(R, 14, (2,))

# The game road is 46 m wide, so the whole circuit is enlarged until its tightest hairpin clears the road edges.
base_radius = min(radii(R, 3))
SCALE = max(1.0, MIN_RADIUS / base_radius)
R = [[p[0] * SCALE, p[1] * SCALE, p[2]] for p in R]
print('tightest real bend radius', round(base_radius, 1), 'm -> scale', round(SCALE, 3), '; now', round(min(radii(R, 3)), 1), 'm')

# Rotate so the start/finish line is part-way down the longest straight.
start = int(START_FRACTION * n)
R = R[start:] + R[:start]
seg = [math.dist(R[i][:2], R[(i + 1) % n][:2]) for i in range(n)]
cum2 = [0.0]
for s in seg:
    cum2.append(cum2[-1] + s)

# Height: exaggerate, then keep grades gentle so the cars never look like they take off on crests.
Y = [p[2] * VERTICAL for p in R]
Y = [y for _, _, y in gauss([[0, 0, y] for y in Y], 6, (2,))]
grade = max(abs(Y[(i + 1) % n] - Y[i]) / seg[i] for i in range(n))

# Sector markers: contiguous tight runs of the final centreline.
S = gauss(R, 1.5, (0, 1))
rad = radii(S, 6)


def heading(i):
    a, b = S[i], S[(i + 1) % n]
    return math.atan2(b[1] - a[1], b[0] - a[0])


turn = []
for i in range(n):
    d = heading((i + 1) % n) - heading(i)
    turn.append((d + math.pi) % (2 * math.pi) - math.pi)
runs, cur = [], None
for i in range(n):
    if rad[i] < 260:
        cur = [i, i] if cur is None else [cur[0], i]
    elif cur is not None:
        runs.append(tuple(cur))
        cur = None
if cur:
    runs.append(tuple(cur))
corners = []
for a, b in runs:
    ang = math.degrees(sum(turn[k] for k in range(a, b + 1)))
    if abs(ang) >= 20:
        corners.append(dict(a=cum2[a], b=cum2[b], angle=round(ang), r=round(min(rad[a:b + 1])), y=round(Y[(a + b) // 2])))
corners.sort(key=lambda c: c['a'])
for c in corners:
    print('corner', c)

big = [c for c in corners if abs(c['angle']) >= 50]
for c in big:
    k = next(i for i in range(n) if cum2[i] >= (c['a'] + c['b']) / 2)
    c['z'] = S[k][1]
named = {}
named['doohan'] = big[0]
southern = max(big[1:], key=lambda c: c['z'])
named['southern'] = southern
rest = [c for c in big if c not in named.values()]
lukey = max(rest, key=lambda c: c['y'])
named['lukey'] = lukey
rest = [c for c in rest if c is not lukey]
honda = min(rest, key=lambda c: c['r'])
named['honda'] = honda
rest = [c for c in rest if c is not honda]
for key, c in zip(['siberia', 'hayshed', 'stoner'], rest):
    named[key] = c
named = {key: round(max(0, c['a'] - 20), 1) for key, c in sorted(named.items(), key=lambda kv: kv[1]['a'])}
total = sum(seg)
print('sectors', named, 'grade', round(grade * 100, 1), '%', 'length', round(total), 'y range', round(min(Y)), round(max(Y)))

# Pickups on the longest straights, away from bends.
gaps, prev = [], 0.0
for c in corners:
    gaps.append((c['a'] - prev, prev))
    prev = c['b']
gaps.append((total - prev, prev))
longest = sorted(sorted(gaps, reverse=True)[:5], key=lambda g: g[1])
pickups = [[round(a + length * (.62 if i % 2 else .5)), i % 2, 'nitro' if i % 2 else 'boost'] for i, (length, a) in enumerate(longest)]

terrain = SRC['terrain']
data = dict(
    length=round(total, 2),
    vertical=VERTICAL,
    route=[round(v, 1) for i in range(n) for v in (R[i][0], Y[i], R[i][1])],
    sectors=named,
    corners=[[round(c['a']), round(c['b']), c['r'], c['angle']] for c in corners],
    pickups=pickups,
    terrain=dict(x0=round(terrain['x0'] * SCALE), z0=round(terrain['z0'] * SCALE), step=round(terrain['step'] * SCALE), cols=terrain['cols'], rows=terrain['rows'],
                 heights=[round(h) for h in terrain['heights']]),
)
out = ROOT / 'src/race/island-data.js'
header = ('// Generated by tools/build-phillip-island.py. Track: OpenStreetMap contributors (ODbL); '
          'terrain: Copernicus GLO-90 via Open-Meteo.\nexport const ISLAND=')
out.write_text(header + json.dumps(data, separators=(',', ':')) + ';\n')
print('wrote', out, out.stat().st_size // 1024, 'KB')
