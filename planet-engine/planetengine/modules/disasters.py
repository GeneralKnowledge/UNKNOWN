"""Disasters and slow change: great eruptions, years of extreme weather, and climate pushed from outside.

They are circumstances, not outcomes. The settings say how often they come, or exactly when; what dies, what moves and what
takes its place is worked out by the same rules as on any other day.

  eruptions  floods of lava that cover a country. Their gas adds carbon to the air for a hundred thousand years, and the climate, the
             rivers and the sea answer. The end-Permian ones gave 3e17 to 1e18 mol of carbon in about 75,000 years and raised
             CO2 six-fold (Wu et al. 2021). Each opens with years of cold under a veil of sulphur
  weather    drought, heat, cold or storms far beyond what a region is used to, for years on end. How often and how
             strong on Earth over millions of years is not known, so these numbers are assumed
  swing      light or air that slowly warm and cool the whole planet, in W/m2. Not explained, only given
  planned    any of these, or a rock from space, at a year you choose

Not included: acid rain, poison, lava itself, ozone loss, fires.
"""

import math
import random

from ..constants import YEAR

ERUPTIONS = 4e-8                 # per year on Earth: about one great lava flood in 25 million years. Order of magnitude
LEAST_CARBON, MOST_CARBON = 1e17, 2e18       # mol of one eruption
RARER = 1.0                      # twice the carbon, half as often. Assumed
LASTS = 1e5                      # years that one goes on
WEATHER = 5e-7                   # per year: one catastrophe of weather somewhere in 2 million years. Assumed
LANDS = ("land", "cold land", "far land", "high ground")
SEAS = ("sunlit water", "cold sea")
# What a crisis of strength 1 does while it lasts. cooler K, dim share of light lost, or that plants short of water cannot use, dry times as dry, gales deaths a year on top. Assumed,
# except that a veil of sulphur cools by 1.5 to 8 K in published models
CRISES = {
    "winter": {"cooler": 4.0, "dim": 0.15, "years": 10.0, "where": LANDS + SEAS},
    "drought": {"dry": 1.6, "dim": 0.5, "years": 30.0, "where": LANDS},
    "heat": {"cooler": -8.0, "years": 5.0, "where": LANDS + SEAS},
    "cold": {"cooler": 8.0, "years": 5.0, "where": LANDS + SEAS},
    "storms": {"gales": 3.0, "years": 3.0, "where": LANDS + SEAS},
}
KINDS = (*CRISES, "eruption", "rock", "warming", "cooling")
RESOLVED = 3e6                   # years after a great disaster during which steps stay short
SHORTEST = 2e4                   # years, the shortest of these steps
MOST_WEATHER = 3                 # catastrophes of weather that count in one step


class Wrong(ValueError):
    """Settings that make no sense."""


def read(settings):
    """Checks the `disasters` section and fills in what was left out."""
    out = {"eruptions": float(settings.get("eruptions", 0.0)), "weather": float(settings.get("weather", 0.0)), "swing": None, "planned": []}
    for name in ("eruptions", "weather"):
        if not 0 <= out[name] <= 100:
            raise Wrong(f"disasters.{name} must lie between 0 and 100")
    if settings.get("swing"):
        swing = settings["swing"]
        watts, period = float(swing.get("watts", 5.0)), float(swing.get("period_years", 5e6))
        if set(swing) - {"watts", "period_years"} or not 0 <= watts <= 60 or not 1e5 <= period <= 1e10:
            raise Wrong("disasters.swing takes watts, from 0 to 60, and period_years, from 100,000 up")
        out["swing"] = {"watts": watts, "period": period}
    for one in settings.get("planned") or []:
        kind, at = one.get("kind"), one.get("at_years")
        allowed = {"kind", "at_years"} | ({"km"} if kind == "rock" else {"carbon"} if kind == "eruption" else {"watts", "years"}
                                          if kind in ("warming", "cooling") else {"strength", "years", "where"})
        if kind not in KINDS or at is None or float(at) < 0 or set(one) - allowed:
            raise Wrong(f"a planned disaster needs a kind ({', '.join(KINDS)}), at_years, and nothing but {', '.join(sorted(allowed - {'kind', 'at_years'}))}")
        plan = {"kind": kind, "at": float(at), "planned": True}
        if kind == "rock":
            plan["km"] = float(one.get("km", 12.0))
            if not 10 <= plan["km"] <= 1000:
                raise Wrong("a rock from space needs km from 10 to 1000")
        elif kind == "eruption":
            plan.update(carbon=float(one.get("carbon", 1e18)), years=LASTS)
            if not 0 < plan["carbon"] <= 1e20:
                raise Wrong("an eruption needs carbon in mol, up to 1e20")
        elif kind in ("warming", "cooling"):
            plan.update(watts=float(one.get("watts", 8.0)) * (1 if kind == "warming" else -1), years=float(one.get("years", 1e7)))
            if not 0 < abs(plan["watts"]) <= 100 or plan["years"] < 1e4:
                raise Wrong("warming and cooling need watts, up to 100, and years, from 10,000 up")
        else:
            where = one.get("where")
            if where and where not in CRISES[kind]["where"]:
                raise Wrong(f"{kind} can strike {', '.join(CRISES[kind]['where'])}, not '{where}'")
            plan.update(crisis(kind, float(one.get("strength", 1.0)), [where] if where else None))
            plan["years"] = float(one.get("years", plan["years"]))
            if not 0 < plan["strength"] <= 20 or not 0 < plan["years"] <= 1e4:
                raise Wrong(f"{kind} needs strength up to 20 and years up to 10,000")
        out["planned"].append(plan)
    return out if out["eruptions"] or out["weather"] or out["swing"] or out["planned"] else None


def crisis(kind, strength, where=None):
    usual = CRISES[kind]
    return {"kind": kind, "strength": strength, "where": list(where or usual["where"]), "years": usual["years"],
            "cooler": usual.get("cooler", 0.0) * strength, "dim": 1 - (1 - usual.get("dim", 0.0)) ** strength,
            "dry": 1 + (usual.get("dry", 1.0) - 1) * strength, "gales": usual.get("gales", 0.0) * strength}


class Disasters:
    writes = ("forced", "erupting", "crises")

    def __init__(self, planet):
        self.planet, plan = planet, planet.disasters
        self.swing, self.weather = plan["swing"], plan["weather"] * WEATHER
        self.slow = [one for one in plan["planned"] if one["kind"] in ("warming", "cooling")]
        self.sudden = [one for one in plan["planned"] if one["kind"] in CRISES]
        self.rocks = [one for one in plan["planned"] if one["kind"] == "rock"]
        self.eruptions = [one for one in plan["planned"] if one["kind"] == "eruption"] + self._drawn(plan["eruptions"] * ERUPTIONS)
        self.marks = sorted(one["at"] for one in self.sudden + self.rocks + self.eruptions)

    def _drawn(self, rate):
        """All eruptions of the run, settled before it starts, so that steps of any length meet the same ones."""
        chance, at, out = random.Random(f"{self.planet.name}:{self.planet.luck}:eruptions"), 0.0, []
        while rate > 0:
            at += chance.expovariate(rate)
            if at >= self.planet.duration_years:
                break
            out.append({"kind": "eruption", "at": at, "years": LASTS, "carbon": min(MOST_CARBON, LEAST_CARBON * (1 - chance.random()) ** (-1 / RARER))})
        return out

    def start(self, state):
        pass

    def step(self, state, dt):
        now, years = state.time / YEAR, dt / YEAR
        until = now + years
        state.forced = self.push(now + 0.5 * years)
        shared = lambda one: max(0.0, min(until, one["at"] + one["years"]) - max(now, one["at"]))
        state.erupting = sum(one["carbon"] / one["years"] * shared(one) for one in self.eruptions) / years if years else 0.0
        begun = lambda some: [one for one in some if now <= one["at"] < until]
        state.crises = [dict(one) for one in begun(self.sudden)]
        for one in begun(self.eruptions):
            veil = crisis("winter", min(2.0, (one["carbon"] / 5e17) ** (1 / 3)))
            state.crises.append(veil | {"kind": "eruption", "carbon": one["carbon"], "planned": one.get("planned", False)})
        if self.weather and years:
            state.crises += self._weather(state, now, years)

    def _weather(self, state, now, years):
        chance = random.Random(f"{self.planet.name}:{self.planet.luck}:weather:{state.time:.9e}")
        many, left = 0, self.weather * years
        while (left := left - chance.expovariate(1.0)) > 0 and many < 1000:
            many += 1
        out = []
        for _ in range(many):
            kind = chance.choice(("drought", "heat", "cold", "storms"))
            out.append(crisis(kind, min(4.0, 0.7 * (1 - chance.random()) ** -0.5), [chance.choice(CRISES[kind]["where"])]))
        return sorted(out, key=lambda one: -one["strength"])[:MOST_WEATHER]

    def push(self, year):
        """W/m2 that slow change adds in this year."""
        out = self.swing["watts"] * math.sin(2 * math.pi * year / self.swing["period"]) if self.swing else 0.0
        for one in self.slow:                      # comes in the first quarter of its time and goes in the last
            along = (year - one["at"]) / one["years"]
            out += one["watts"] * min(1.0, max(0.0, 4 * min(along, 1 - along)))
        return out

    def limit(self, state):
        """Steps end where a disaster begins, and stay short until life has had time to recover."""
        now, out = state.time / YEAR, float("inf")
        if self.swing:
            out = self.swing["period"] / 10
        for one in self.slow:
            if now < one["at"]:
                out = min(out, max(1.0, one["at"] - now))
            elif now < one["at"] + one["years"]:
                out = min(out, one["years"] / 12)
        for at in self.marks:
            if now < at:
                out = min(out, max(1.0, at - now))
                break
            if now - at < RESOLVED:
                out = min(out, max(SHORTEST, 0.4 * (now - at)))
        return out * YEAR
