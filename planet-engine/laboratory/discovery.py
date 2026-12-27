"""The discovery engine: compares finished histories with each other and says what is unusual about each.

There is no score for a world. Eleven signals are measured apart, each history gets its rank in every one of them (its
profile), and the most unusual few of each signal become finds. What counts as unusual follows from the other histories
in the universe, never from Earth and never from how much life there is. Every find names the moment and the species in
the record it rests on.
"""

import math
from collections import Counter
from itertools import combinations

from . import digest
from .digest import WAYS, way_text

SIGNALS = {
    "novelty": "Organisms unlike those on any other world",
    "persistence": "Life that lasts longer than on similar planets",
    "complexity": "Bodies with more kinds of parts and cells",
    "ecological change": "The way life feeds itself turns over",
    "convergence": "The same step taken many times, independently",
    "divergence": "Close relatives that become very different",
    "migration": "Life that keeps moving between habitats",
    "resilience": "Life that comes back after a collapse",
    "rarity": "Things that happened in very few histories",
    "emergence": "Ways of living seen nowhere else",
    "invention": "Evolution that is still making new designs at the end",
}
PER_SIGNAL = 3          # finds to report for each signal
ALIKE = 8               # planets to compare a planet with
PLACE = ["the open water", "the vents", "the cracks in the rock", "the sunlit water", "the land", "the high ground", "the clouds", "the cold sea", "the cold land", "the far land"]
IN = ["in the open water", "at the vents", "in cracks of the rock", "in the sunlit water", "on land", "on high ground", "in the clouds", "in the cold sea", "on cold land", "on the far land"]

# Facts in words: when true, when false. Those without a second text say nothing when they are absent.
WORDS = {
    "no star": ("it has no star", None), "low gravity": ("gravity is low", None), "high gravity": ("gravity is high", None),
    "no land": ("the planet began without any land", None), "mostly land": ("most of it is dry land", None), "towering mountains": ("its mountains stand over 20 km high", None),
    "long ice": ("ice covered all of it for over 1.5 billion years", None), "many freezes": ("it froze over three times or more", None),
    "boiled": ("its seas boiled", None), "sea froze solid": ("its sea froze solid", None),
    "sea cut off from rock": ("dense ice cut its sea off from the rock", None), "kneaded": ("tides heat it more than radioactivity does", None),
    "windows in the ice": ("volcanoes kept windows in its ice open", None), "struck by a giant": ("a rock of over 300 km struck it", None),
    "warm without a star": ("thick hydrogen kept a sea open without a star", None), "lost its hydrogen": ("it lost its hydrogen to space", None),
    "ate its air": ("life turned most of the hydrogen in the air into methane", None), "open sea in the dark": ("life filled an open sea that no star lit", None),
    "emptied by a rock": ("a rock from space ended all life", None), "life from next door": ("its life came inside a stone from the planet next door", None),
    "strangers": ("cells of another tree of life arrived and settled", None), "two trees": ("two trees of life lived side by side for over 100 million years", None),
    "strangers took over": ("which tree of life ruled changed", None),
    "light": ("life learned to feed on light", "nothing ever fed on light"), "splits water": ("life learned to split water", None),
    "oxygen": ("oxygen gathered in the air", "the air never held oxygen"), "much oxygen": ("the air filled with oxygen", None),
    "hunters": ("hunters appeared", "nothing ever hunted"), "large hunters": ("hunters grew large enough to see", None),
    "visible": ("bodies grew large enough to see", "nothing ever grew large enough to see"), "ten centimetres": ("a body reached ten centimetres", None),
    "a metre": ("a body reached a metre", None), "on land": ("life settled on land", None), "bodies on land": ("visible creatures lived on land", None),
    "high up": ("life settled the high ground", None), "in the clouds": ("life settled the clouds", None),
    "flies": ("bodies took to the air", None), "never lands": ("a creature lived in the air and never landed", None),
    "back to sea": ("land creatures went back to the water", None), "in the rock": (None, "nothing ever settled in the rock"),
    "died out": ("all life died out at some point", None), "started again": ("life started a second time from nothing", None), "alive at the end": ("something is alive at the end", None),
    "plague": ("a new disease took hold and its host all but vanished", None), "defences": ("bodies grew defences against disease", None),
    "divided work": ("cells of one body divided the work", None), "lava floods": ("lava flooded a country", None),
    "recovered": ("life made up for a great disaster", None), "far shore": ("life reached a far continent", None),
    "few species": ("there were never more than four species at once", None), "breathes oxygen": ("life learned to breathe oxygen", None),
}
PLANET = {"no star", "low gravity", "high gravity", "no land", "mostly land", "towering mountains", "long ice", "many freezes", "boiled", "sea froze solid",
          "sea cut off from rock", "kneaded", "windows in the ice", "struck by a giant", "warm without a star", "lost its hydrogen"}
# The event behind a fact, so that a find can point at its moment.
MOMENT = {"light": "light", "splits water": "light 5", "oxygen": "oxygen", "much oxygen": "oxygen half", "hunters": "hunters", "large hunters": "large hunters",
          "visible": "visible", "ten centimetres": "handful", "a metre": "metre", "on land": "settles land", "bodies on land": "land bodies",
          "high up": "settles high ground", "in the clouds": "settles clouds", "flies": "flight", "never lands": "never lands",
          "back to sea": "back to sea", "died out": "life ends", "started again": "life again", "windows in the ice": "openings", "emptied by a rock": "impact deadly", "lost its hydrogen": "hydrogen gone", "ate its air": "hydrogen eaten", "life from next door": "seeded", "strangers": "strangers",
          "two trees": "strangers", "defences": "guard", "divided work": "roles", "lava floods": "disaster eruption", "recovered": "recovered", "far shore": "settles far land", "strangers took over": "takeover"}


def age(years):
    return f"{years / 1e9:.2f} billion years" if years >= 1e9 else f"{years / 1e6:.0f} million years"


def often(times):
    return {1: "once", 2: "twice"}.get(times, f"{times} times")


def size_text(metres):
    for unit, name in ((1, "m"), (1e-2, "cm"), (1e-3, "mm")):
        if metres >= unit:
            return f"{float(f'{metres / unit:.2g}'):g} {name}"
    if metres >= 1e-4:
        return f"{float(f'{metres / 1e-3:.2g}'):g} mm"
    count = f"{float(f'{metres / 1e-6:.2g}'):g}"
    return f"{count} thousandth{'' if count == '1' else 's'} of a mm"


def profiles(digests):
    """For each history: {signal: {value, text, years, species}}. A signal is missing where it has no meaning."""
    out = [{} for _ in digests]
    alive = [i for i, d in enumerate(digests) if d["facts"]["life"]]
    if not alive:
        return out
    for signal in (_novelty, _persistence, _complexity, _change, _convergence, _divergence, _migration, _resilience, _rarity, _emergence, _invention):
        name = signal.__name__[1:].replace("change", "ecological change")
        for i, found in signal(digests, alive).items():
            if found and found["value"] > 0:
                out[i][name] = found
    for name in SIGNALS:       # rank: the share of living histories that this one beats or equals
        values = [out[i][name]["value"] if name in out[i] else 0.0 for i in alive]
        for i in alive:
            if name in out[i]:
                out[i][name]["rank"] = round(sum(v <= out[i][name]["value"] for v in values) / len(values), 3)
    return out


def _found(value, text, years=None, species=None):
    return {"value": round(float(value), 4), "text": text, "years": years, "species": species}


def describe(one):
    ways = sorted(one["ways"].items(), key=lambda x: -x[1])
    lives = " and ".join(way_text(way) for way, share in ways[:2] if share > 0.2) or "almost nothing"
    return f"a creature {size_text(one['size'])} across, {IN[one['home']]}, living on {lives}"


def _novelty(digests, alive):
    """How far the strangest species of a history lies from its nearest likeness on every other world."""
    everyone = [(digests[i]["world"], one["traits"]) for i in alive for one in digests[i]["species"].values()]
    out = {}
    for i in alive:
        best = None
        for one in digests[i]["species"].values():
            near = {}
            for world, traits in everyone:
                if world != digests[i]["world"]:
                    near[world] = min(near.get(world, math.inf), math.dist(traits, one["traits"]))
            closest = sorted(near.values())[:3]
            value = sum(closest) / len(closest) if closest else 0.0
            if best is None or value > best[0]:
                best = (value, one)
        if best:
            out[i] = _found(best[0], f"Far from anything on the other worlds: {describe(best[1])}", best[1]["born"], best[1]["id"])
    return out


def _persistence(digests, alive):
    """How much longer life lasted than on the planets most like this one, counted from the same moment: its own start."""
    points = digest.scaled([d["place"] for d in digests])
    out = {}
    for i in alive:
        others = {}
        for j in alive:
            if digests[j]["world"] != digests[i]["world"]:
                others.setdefault(digests[j]["world"], []).append(j)
        near = sorted(others, key=lambda w: math.dist(points[i], points[others[w][0]]))[:ALIKE]
        spans = sorted(digests[j]["alive_years"] for w in near for j in others[w])
        if not spans:
            continue
        usual = spans[len(spans) // 2]
        more = digests[i]["alive_years"] - usual
        out[i] = _found(max(0.0, more / 1e9), f"Something stayed alive for {age(digests[i]['alive_years'])}, where life on the planets most like it managed {age(usual)}")
    return out


def _complexity(digests, alive):
    """Kinds of parts in one body, weighed with its number of cells. Size alone does not count."""
    out = {}
    for i in alive:
        value = lambda one: len(one["parts"]) + 0.15 * math.log2(max(1.0, one["cells"]))
        one = max(digests[i]["species"].values(), key=value, default=None)
        if one:
            out[i] = _found(value(one), f"One body with {len(one['parts'])} kinds of parts ({', '.join(one['parts'])}): {describe(one)}", one["born"], one["id"])
    return out


def _change(digests, alive, span=1.5e8):
    """The largest swing, within 150 million years, in what the living world as a whole feeds on."""
    out = {}
    for i in alive:
        d, best = digests[i], None
        for a, (start, before) in enumerate(zip(d["years"], d["economy"])):
            if not before or start < 1e7:
                continue
            for end, after in zip(d["years"][a + 1:], d["economy"][a + 1:]):
                if end - start > span:
                    break
                if after:
                    moved = sum(abs(before.get(w, 0) - after.get(w, 0)) for w in set(before) | set(after)) / 2
                    if best is None or moved > best[0] + 0.02:
                        best = (moved, start, end, max(before, key=before.get), max(after, key=after.get))
        turns = sum(1 for x, y in zip(d["economy"], d["economy"][1:]) if x and y and max(x, key=x.get) != max(y, key=y.get))
        if best and best[3] != best[4]:
            out[i] = _found(best[0] * (1 + turns), f"What most of life feeds on changed {often(turns)}. The largest turn, from {way_text(best[3])} to "
                            f"{way_text(best[4])}, took at most {age(best[2] - best[1])}", best[2])
    return out


def _convergence(digests, alive):
    """How often the same step was taken by lines whose known ancestors had not taken it, against what is usual for that step."""
    out, usual = {}, {}
    for step in digest.GAINS:
        counts = sorted(len(digests[i]["gains"][step]) for i in alive if digests[i]["gains"][step]) or [1]
        usual[step] = counts[len(counts) // 2]
    for i in alive:
        step = max(digest.GAINS, key=lambda s: len(digests[i]["gains"][s]) / (usual[s] + 1))
        times = len(digests[i]["gains"][step])
        if times >= 2:
            out[i] = _found(times / (usual[step] + 1), f"The step to {step} was taken {times} separate times", None, digests[i]["gains"][step][0])
    return out


def _divergence(digests, alive):
    out = {}
    for i in alive:
        s = digests[i]["split"]
        if s:
            a, b = (digests[i]["species"][str(s[k])] for k in "ab")
            out[i] = _found(s["value"], f"Two close relatives, {age(s['years'])} apart: {describe(a)}; and {describe(b)}", max(a["born"], b["born"]), b["id"])
    return out


def _migration(digests, alive):
    """Moves of whole lines between habitats, counting each route by the root of its traffic, so that variety weighs most."""
    out = {}
    for i in alive:
        routes = digests[i]["travels"]
        if routes:
            total, busiest = sum(map(len, routes.values())), max(routes, key=lambda r: len(routes[r]))
            a, b = map(int, busiest.split(">"))
            out[i] = _found(sum(len(x) ** 0.5 for x in routes.values()), f"Lines of descent changed habitat {often(total)} along {len(routes)} route{'s' if len(routes) > 1 else ''}, most often from "
                            f"{PLACE[a]} to {PLACE[b]}", None, routes[busiest][0])
    return out


def _resilience(digests, alive):
    """The deepest collapse of living matter that was made good again, in powers of ten."""
    out = {}
    for i in alive:
        years, mass = digests[i]["years"], digests[i]["mass"]
        best, top, low = None, None, None
        for when, m in zip(years, mass):
            if top is None or m >= 0.5 * top[1]:
                if low and low[1] < 0.1 * top[1]:
                    depth = math.log10(top[1] / max(low[1], 1.0))
                    if best is None or depth > best[0]:
                        best = (depth, low[0], when)
                if top is None or m > top[1] or low and low[1] < 0.1 * top[1]:
                    top = (when, m) if m > 0 else None
                low = None
            elif low is None or m < low[1]:
                low = (when, m)
        if best:
            left = 10 ** best[0]
            out[i] = _found(best[0], f"Living matter fell to one part in {float(f'{left:.1g}'):,.0f} and grew back within {age(best[2] - best[1])}", best[1])
    return out


def _rarity(digests, alive):
    """Rare facts and rare pairs of facts, found by counting. Nobody lists beforehand which ones to look for."""
    n = len(alive)
    said = {i: {(k, v) for k, v in digests[i]["facts"].items() if k in WORDS and WORDS[k][0 if v else 1]} for i in alive}
    single = Counter(x for i in alive for x in said[i])
    worlds = {}
    for i in alive:
        for pair in combinations(sorted(said[i]), 2):
            worlds.setdefault(pair, set()).add(digests[i]["world"])
    pairs, out = Counter(p for i in alive for p in combinations(sorted(said[i]), 2)), {}
    for i in alive:
        best = None
        for (k, v) in said[i]:
            if k not in PLANET and v and single[k, v] <= 0.1 * n:
                value = math.log10(n / single[k, v])
                if best is None or value > best[0]:
                    best = (value, (k, v), None, single[k, v])
        for pair in combinations(sorted(said[i]), 2):
            if all(k in PLANET for k, _ in pair) or pairs[pair] > 0.1 * n:
                continue
            expected = single[pair[0]] * single[pair[1]] / n
            value = math.log10(max(1.0, expected / pairs[pair])) + 0.5 * math.log10(n / pairs[pair])     # rarer than chance would have it
            if best is None or value > best[0]:
                best = (value, *pair, pairs[pair])
        if best:
            value, one, two, count = best
            told = [WORDS[k][0 if v else 1] for k, v in sorted((x for x in (one, two) if x), key=lambda x: (x[0] in PLANET, not x[1]))]
            text = told[0] if len(told) == 1 else f"{told[0]}, although {told[1]}"
            moment = next((digests[i]["events"][MOMENT[k]][0] for k, v in (one, two or one) if v and MOMENT.get(k) in digests[i]["events"]), None)
            out[i] = _found(value, f"{text[0].upper()}{text[1:]}. This happened in {count} of {n} living histories", moment)
            actor = next((digests[i]["actors"][MOMENT[k]] for k, v in (one, two or one) if v and MOMENT.get(k) in digests[i]["actors"]), None)
            out[i]["species"], out[i]["key"] = actor, [one, two]
    return out


def _emergence(digests, alive):
    """Combinations of place, body and ways of living that no other world has shown."""
    def niche(one):
        ways = tuple(sorted(w for w, share in one["ways"].items() if share > 0.2))
        return one["home"], ways, one["size"] >= digest.VISIBLE
    held = {}
    for i in alive:
        for one in digests[i]["species"].values():
            held.setdefault(niche(one), set()).add(digests[i]["world"])
    out = {}
    for i in alive:
        own = {}
        for one in digests[i]["species"].values():
            if len(held[niche(one)]) == 1 and niche(one)[1]:
                own.setdefault(niche(one), one)
        if own:
            best = max(own.values(), key=lambda one: (len([s for s in one["ways"].values() if s > 0.2]), one["size"]))
            out[i] = _found(len(own), f"{len(own)} way{'s' if len(own) > 1 else ''} of living that no other world has, such as {describe(best)}", best["born"], best["id"])
    return out


def _invention(digests, alive):
    """New designs that last, counted in the last third of the history. See openness.py."""
    out = {}
    for i in alive:
        found = digests[i].get("open")
        if found and found["late"]:
            third = max(1, len(found["novelty"]) // 3)
            new = sum(found["novelty"][-third:])
            pace = {"slower": "slower than before", "faster": "faster than before", "steady": "about as fast as before"}[found["pace"]]
            out[i] = _found(found["late"], f"In the last third of its history {new} lasting designs appeared that had never been there, {pace}; {found['designs']} in all", found["years"][-third])
    return out


def finds(digests, ranked):
    """The catalogue: for each signal the most unusual histories, one from each world at most."""
    out = []
    for name in SIGNALS:
        order = sorted((i for i in range(len(digests)) if name in ranked[i]), key=lambda i: -ranked[i][name]["value"])
        worlds = []
        for i in order:
            if digests[i]["world"] in worlds or len(worlds) == PER_SIGNAL:
                continue
            worlds.append(digests[i]["world"])
            kin = [j for j in range(len(digests)) if digests[j]["world"] == digests[i]["world"]]
            same = sum(name in ranked[j] and ranked[j][name].get("rank", 0) >= 0.8 for j in kin)
            out.append({"signal": name, "world": digests[i]["world"], "number": digests[i]["number"], "kin": len(kin), "same": same, "place": len(worlds), **ranked[i][name]})
    return out


def report(universe):
    """Everything the discovery engine has to say about a universe as far as it has run."""
    digests = universe.digests()
    ranked = profiles(digests)
    return {"histories": [{"world": d["world"], "number": d["number"], "profile": p} for d, p in zip(digests, ranked)], "finds": finds(digests, ranked), "signals": SIGNALS}
