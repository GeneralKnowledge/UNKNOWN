"""Goes round everything tools/touch.gd wrote down: what could a person walk
through, and what is standing on nothing?  python3 tools/touch.py /tmp/touch"""
import json, sys
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

at = sys.argv[1]
only = sys.argv[2] if len(sys.argv) > 2 else ""
lines = [json.loads(l) for l in open(at + "/things.jsonl")]
ox, oy, oz, nx, ny, nz, cell = lines[0]["field"]
nx, ny, nz = int(nx), int(ny), int(nz)
data = np.fromfile(at + "/field.bin", "<f4").reshape(nz, ny, nx)


def dist(p):
    q = (p - [ox, oy, oz]) / cell
    i = np.clip(np.floor(q).astype(int), 0, [nx - 2, ny - 2, nz - 2])
    f = np.clip(q - i, 0, 1)
    d = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = abs(1 - a - f[:, 0]) * abs(1 - b - f[:, 1]) * abs(1 - c - f[:, 2])
                d = d + w * data[i[:, 2] + c, i[:, 1] + b, i[:, 0] + a]
    return d


STEP = 0.05 if only else 0.09


def points(tri, step=STEP):
    """Points all over some triangles, never further apart than step."""
    out = []
    for _ in range(9):
        if not len(tri):
            break
        e = np.stack([np.linalg.norm(tri[:, k] - tri[:, (k + 1) % 3], axis=1) for k in range(3)], 1)
        big = e.max(1) > step
        out.append(tri[~big].mean(1))
        out.append(tri[~big][:, 0])
        t, k = tri[big], e[big].argmax(1)
        r = np.arange(len(t))
        a, b, c = t[r, k], t[r, (k + 1) % 3], t[r, (k + 2) % 3]
        m = (a + b) / 2
        tri = np.concatenate([np.stack([a, m, c], 1), np.stack([m, b, c], 1)])
    out.append(tri.mean(1))
    return np.concatenate(out)


# What moves, or is meant to be walked into. It sees to itself.
MOVES = ("Procession", "/Door", "/Moves", "EngineRoom/@", "Mill/@", "Well/@", "Taper/", "Grove/", "ChainRenderer", "PartRenderer", "Cells/Flock", "Porter", "Heart/", "Expected", "Serpent", "River")
LIGHT = ("shaft.gdshader", "flame.gdshader", "smoke.gdshader", "blood_fall.gdshader")
meshes, P, who, names = {}, [], [], []
for l in lines[1:]:
    if only and only not in l["name"] or l["paint"] in LIGHT:
        continue
    k = l["mesh"]
    if k not in meshes:
        meshes[k] = np.fromfile(f"{at}/m{k}.bin", "<f4").reshape(-1, 3, 3)
    for t in l["places"]:
        t = np.array(t).reshape(3, 4)
        tri = meshes[k] @ t[:, :3].T + t[:, 3]
        if not len(tri) or np.ptp(tri.reshape(-1, 3), axis=0).max() > 40:
            continue
        p = points(tri)
        p = np.unique(np.round(p / STEP * 1.3).astype(np.int32), axis=0) * STEP / 1.3
        P.append(p)
        who.append(np.full(len(p), len(names)))
        names.append((l["name"].removeprefix("Descent/").removeprefix("Hollow/"), l["paint"]))
P, who = np.concatenate(P), np.concatenate(who)
near = dist(P)
print(len(P), "points,", len(names), "things")

# --- What can be walked through: open floor, and something at the height of a person.
keep = near > 0.10
Q, w = P[keep], who[keep]
floor = Q.copy()
for _ in range(24):
    floor[:, 1] -= np.clip(dist(floor), 0.0, 1.0) * 0.95
high = Q[:, 1] - floor[:, 1]
in_way = (high > 0.35) & (high < 1.65)
Q, w, floor = Q[in_way], w[in_way], floor[in_way]
for h in (0.40, 0.95, 1.66):
    ok = dist(floor + [0, h, 0]) > 0.30
    Q, w, floor = Q[ok], w[ok], floor[ok]

# --- Hitboxes: every square of ground with something standing on it.
KEPT = not only
if KEPT:
    moves = np.array([any(m in n for m in MOVES) for n, _ in names])
    k = ~moves[w]
    # A rail with people on it goes by all day: it is taken from end to end.
    rail = np.array(["Bleeding/@Node3D" in n for n, _ in names])[w] & k
    if rail.any():
        ends = np.arange(Q[rail][:, 2].min(), Q[rail][:, 2].max(), 0.1)
        for x in np.unique(np.floor(Q[rail][:, 0] / 0.1)):
            on = rail & (np.floor(Q[:, 0] / 0.1) == x)
            if on.sum() < 40:
                continue
            for y in [Q[on][:, 1].min(), Q[on][:, 1].max()]:
                level = np.median(floor[on][:, 1])
                Q = np.concatenate([Q, np.column_stack([np.full(len(ends), (x + 0.5) * 0.1), np.full(len(ends), y), ends])])
                floor = np.concatenate([floor, np.column_stack([np.zeros(len(ends)), np.full(len(ends), level), np.zeros(len(ends))])])
                w = np.concatenate([w, np.full(len(ends), w[on][0])])
                k = np.concatenate([k, np.ones(len(ends), bool)])
                rail = np.concatenate([rail, np.zeros(len(ends), bool)])
                on = np.concatenate([on, np.zeros(len(ends), bool)])
    c = np.floor(Q[k][:, [0, 2]] / 0.1).astype(int)
    lift = np.round(floor[k][:, 1] / 1.5).astype(int)
    u, inv = np.unique(np.column_stack([c, lift]), axis=0, return_inverse=True)
    inv = inv.ravel()
    lo, hi = np.full(len(u), 1e9), np.full(len(u), -1e9)
    np.minimum.at(lo, inv, Q[k][:, 1])
    np.maximum.at(hi, inv, Q[k][:, 1])
    # One height for a square; where two floors cross, the upper one is left alone.
    first = np.unique(u[:, :2], axis=0, return_index=True)[1]
    cells = np.column_stack([u[first, :2], np.round(lo[first] * 100 - 4), np.round(hi[first] * 100 + 4)]).astype("<i4")
    # Nobody gets further in than two squares.
    has = {(x, z) for x, z, _, _ in cells}
    cells = np.array([c for c in cells if any((c[0] + a, c[1] + b) not in has for a in range(-2, 3) for b in range(-2, 3))], "<i4")
    cells.tofile(at + "/cells.bin")
    print(len(cells), "squares taken up")

    # Can everywhere still be got to?
    near_by = {}
    span = np.arange(-3, 4)
    for x, z, l, h in cells:
        near_by[(x, z)] = (l, h)
    cx, cz, cl, ch = cells.T
    ground = {}
    for dx in span:
        for dz in span:
            gx, gz = np.maximum(abs(dx) * 0.1 - 0.05, 0), np.maximum(abs(dz) * 0.1 - 0.05, 0)
            if np.hypot(gx, gz) < 0.23:
                for x, z, l, h in zip(cx + dx, cz + dz, cl, ch):
                    ground.setdefault((x, z), []).append((l / 100, h / 100))

    def walk(solid):
        seen, front = {}, []
        for x, y, z, _ in lines[0]["starts"]:
            front.append((round(x * 10), y, round(z * 10)))
        while front:
            f = np.array(front, float)
            p = f * [0.1, 1, 0.1] + [0.05, 0, 0.05]
            for _ in range(8):
                p[:, 1] -= np.clip(dist(p), 0, 0.5) * 0.95
            ok = (f[:, 1] - p[:, 1] < 3.0) & (p[:, 1] - f[:, 1] < 0.1)
            for h in (0.42, 0.95, 1.65):
                ok &= dist(p + [0, h, 0]) > 0.27
            front = []
            for (x, _, z), y, good in zip(f.astype(int), p[:, 1], ok):
                key = (x, z, round(y / 1.5))
                if not good or key in seen or (x, z, key[2] - 1) in seen or (x, z, key[2] + 1) in seen:
                    continue
                if solid and any(h > y + 0.35 and l < y + 1.55 for l, h in ground.get((x, z), ())):
                    continue
                seen[key] = y
                for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    if (x + a, z + b, key[2]) not in seen:
                        front.append((x + a, y + 0.9, z + b))
            front = list({(a, c): (a, b, c) for a, b, c in front}.values())
        return seen

    free, now = walk(False), walk(True)
    print("%.0f square metres to walk on, %.0f with things in the way" % (len(free) / 100, len(now) / 100))
    lost = [(x / 10, y, z / 10) for (x, z, l), y in free.items() if (x, z, l) not in now and not any(h > y + 0.35 and lw < y + 1.55 for lw, h in ground.get((x, z), ()))]
    if lost:
        lost = np.array(lost)
        from scipy.spatial import cKDTree
        pairs = cKDTree(lost).query_pairs(0.15, output_type="ndarray")
        n, lab = connected_components(coo_matrix((np.ones(len(pairs)), pairs.T), (len(lost), len(lost))), False)
        for k in np.argsort(-np.bincount(lab))[:40]:
            m = lost[lab == k]
            if len(m) > 12:
                print("cut off: %6.2f square metres, x %.1f to %.1f, z %.1f to %.1f, y %.1f" % (len(m) / 100, m[:, 0].min(), m[:, 0].max(), m[:, 2].min(), m[:, 2].max(), m[:, 1].mean()))


def label(points, size, reach=1):
    """Which lump each point belongs to, where lumps are cells that touch."""
    c, inv = np.unique(np.floor(points / size).astype(np.int64), axis=0, return_inverse=True)
    inv = inv.ravel()
    base = c.min(0) - 2
    span = c.max(0) - base + 5
    key = lambda q: ((q - base) @ np.concatenate([np.cumprod(span[::-1])[::-1][1:], [1]]))
    k = key(c)
    order = np.argsort(k)
    a, b = [], []
    for off in np.ndindex(*(2 * reach + 1,) * points.shape[1]):
        off = np.array(off) - reach
        if tuple(off) <= (0,) * len(off):
            continue
        kk = key(c + off)
        j = np.searchsorted(k[order], kk)
        j[j == len(k)] = 0
        hit = k[order][j] == kk
        a.append(np.nonzero(hit)[0])
        b.append(order[j[hit]])
    a, b = np.concatenate(a), np.concatenate(b)
    n, lab = connected_components(coo_matrix((np.ones(len(a)), (a, b)), (len(c), len(c))), False)
    return n, lab[inv]


print("\nWALKED THROUGH: size on the floor, middle, whose")
if len(Q):
    n, lab = label(Q[:, [0, 2]], 0.12)
    rows = []
    order = np.argsort(lab, kind="stable")
    for m in np.split(order, np.cumsum(np.bincount(lab))[:-1]):
        s = np.ptp(Q[m], axis=0)
        if max(s[0], s[2]) < 0.12:
            continue
        c = (Q[m].min(0) + Q[m].max(0)) / 2
        u, cnt = np.unique([names[i][0] for i in np.unique(w[m])], return_counts=True)
        rows.append((s[0] * s[2], "%5.1f x %4.1f  at %6.1f %5.1f %6.1f  %s" % (s[0], s[2], *c, ", ".join("%s%d" % (a, b) for a, b in zip(u, cnt))[:150])))
    for r in sorted(rows, reverse=True):
        print(r[1])

print("\nSTANDING ON NOTHING")
n, lab = label(P, STEP * 1.1)
held = np.full(n, 9.0)
np.minimum.at(held, lab, near)
low = np.full(n, 1e9)
np.minimum.at(low, lab, P[:, 1])
rows = {}
first = np.full(n, -1)
first[lab[::-1]] = np.arange(len(P))[::-1]
for k in np.nonzero((held > 0.16) & (held < 9))[0]:
    p = P[first[k]]
    key = (names[who[first[k]]], tuple((p // 4).astype(int)))
    rows.setdefault(key, []).append((held[k], p))
for (nm, _), v in sorted(rows.items(), key=lambda r: r[0][0]):
    print("%3d  %.2f to %.2f m off  near %6.1f %5.1f %6.1f  %s %s" % (len(v), min(a[0] for a in v), max(a[0] for a in v), *v[0][1], *nm))
