"""Planetary History: notices turning points by comparing the state before and after each step."""

from .constants import MYR
from .life import ecology
from .life.genome import MAX_REACTIONS, body, light_text, reaction_text
from .modules.surface import vapour_pressure


def _km(metres):
    return f"{metres / 1000:.3g} km"


def _metres(size):
    return f"{size:.2g} m" if size >= 1 else f"{100 * size:.2g} cm" if size >= 0.01 else f"{1000 * size:.2g} mm"


def _percent(share):
    return "less than 1%" if share < 0.01 else f"{share:.0%}"


SIZES = ((1e-3, "visible", "The first body large enough to see, a millimetre across"), (1e-2, "centimetre", "The first body a centimetre across"),
         (0.1, "handful", "The first body ten centimetres across"), (1.0, "metre", "The first body a metre across"))
VISIBLE = SIZES[0][0]
LAND = 4          # index of the land among the habitats
DRY = (LAND, 5, 8, 9)   # with the high ground, the cold and the far land
CLOUDS = 6
COMMON = 1e4      # mol of carbon, enough of a species or a habitat's life to be worth noting


def living_in(state, index):
    return sum(one["biomass"][index] for one in state.lineages)


def home_of(one):
    """Index of the habitat where most of this species lives."""
    return max(range(len(one["biomass"])), key=one["biomass"].__getitem__)


def main_light(one):
    """(donor, stages) of the pigments that give this species most of its energy, or None."""
    lights = [part for part in one["genome"]["parts"] if part["kind"] == "light"]
    gained = one["energy"][MAX_REACTIONS:]
    if not lights or not gained or sum(gained) <= 0.5 * sum(one["energy"]):
        return None
    best = max(range(len(lights)), key=lambda k: gained[k])
    return lights[best]["donor"], lights[best]["stages"]


def main_reaction(one):
    """(donor, acceptor) that gives this species most of its chemical energy, or None."""
    reactions = [part for part in one["genome"]["parts"] if part["kind"] == "reaction"]
    best = max(range(len(reactions)), key=lambda k: one["energy"][k], default=None)
    return None if best is None or one["energy"][best] <= 0 else (reactions[best]["donor"], reactions[best]["acceptor"])


class Historian:
    """Writes events only from what the simulation did. Each kind of event has one rule below."""

    def __init__(self):
        self.seen = set()
        self.trees = set()      # trees of life that have lived here, and the one that makes up most of what is alive
        self.leading, self.told, self.last_rock, self.last_turn = None, None, -1e30, -1e30
        self.actors = {}        # for turning points of life: the species that made it happen, as it was then

    def look(self, old, new):
        """Events between two states, as (kind, text)."""
        out = []

        def once(kind, text, one=None):
            if kind not in self.seen:
                self.seen.add(kind)
                out.append((kind, text))
                if one:
                    self.actors[kind] = dict(one)

        if old is None:
            once("start", f"The crust is solid and water covers it, {_km(new.ocean_depth)} deep"
                 if new.ocean_depth else "The crust is solid" if new.surface_temperature > 647
                 else "The crust is solid and dry")
            if new.melt_rate > 0:
                once("volcanoes", "Volcanoes are active")
            if new.deep_ice > 0:
                once("sealed", "Dense ice already covers the sea floor and keeps the ocean off the rock")
            if new.surface_temperature > 647:
                once("steam", "It is so hot that all the water is steam")
        if old is not None and old.sunlight > 0 and new.sunlight == 0:
            once("star leaves", "The star is gone. No light falls on the planet any more, " + (
                "but its thick hydrogen keeps heat in" if new.hydrogen and new.ice_mass == 0 else "and its air begins to fall as snow"))
        frozen = [gas for gas, column in new.frosts.items()
                  if column > 0.5 * (column + new.gases[gas]) and f"frost {gas}" not in self.seen]
        if frozen:
            self.seen.update(f"frost {gas}" for gas in frozen)
            names = " and ".join(", ".join(g.replace("_", " ") for g in frozen).rsplit(", ", 1))
            left = sum(new.gases.values()) / (sum(new.gases.values()) + sum(new.frosts.values()))
            out.append(("air freezes", f"The air falls as snow: most of the {names} is frost now, "
                                       f"and {_percent(left)} of the air is left"))
        if old is None:
            return out
        if new.ice_thickness > 0 and new.ocean_depth > 0 and (not new.band_temperatures or new.hydrogen and new.sunlight == 0):
            once("ice", f"Ice has closed over the ocean; the surface is at {new.surface_temperature - 273.15:.0f} °C")
        for km in (1, 10, 50):
            if old.ice_thickness < km * 1000 <= new.ice_thickness:
                once(f"ice {km}", f"The ice shell is {km} km thick")
        if old.hydrogen > 0 and new.hydrogen == 0:
            once("hydrogen gone", f"The last thick hydrogen has been lost to space; it is {new.surface_temperature - 273.15:.0f} °C on average")
        if new.methane > new.hydrogen > 0 and new.lineages:
            once("hydrogen eaten", "Life has turned most of the hydrogen in the air into methane, which holds less heat in")
        if new.ice_convecting and not old.ice_convecting:
            once("churn", "The ice shell starts to churn slowly, warm ice rising under a stiff lid")
        if old.deep_ice == 0 < new.deep_ice and new.ocean_depth > 0:
            once("sealed", "Dense ice covers the sea floor and cuts the ocean off from the rock")
        if old.melt_rate > 0 and new.melt_rate == 0:
            once("volcanoes end", "The last volcanoes go out; radioactivity is the only source of hydrogen left"
                 if new.hydrogen_radiolysis else "The last volcanoes go out")
        if old.ocean_depth > 0 and new.ocean_depth == 0 and new.ice_thickness > 0:
            once("frozen", "The last of the ocean freezes")
        if old.ocean_depth == 0 < new.ocean_depth:
            once("thawed", "Liquid water returns under the ice" if new.ice_mass else "Water rains out of the air again and fills a sea")
        self._climate(old, new, once, out)
        self._air(old, new, once)
        self._rocks(old, new, once, out)
        self._troubles(old, new, once, out)
        self._life(old, new, once, out)
        self._ills(old, new, once, out)
        return out

    def _troubles(self, old, new, once, out):
        """Eruptions, extreme weather and slow change that came, what they cost, and when life had made up for it."""
        for one in new.crises:
            entry = next((x for x in new.toll[len(old.toll):] if x["kind"] == one["kind"]), None)
            if not entry:
                continue
            lost = entry["before"] - entry["least"]
            where = "" if len(one["where"]) > 1 else f" on the {one['where'][0]}" if one["where"][0] in ("land", "cold land", "far land", "high ground") else f" in the {one['where'][0]}"
            deed = {"eruption": "Lava floods a country. A veil of sulphur hides the sun for years, and carbon goes on pouring into the air for a hundred thousand",
                    "winter": f"Years of cold and dim light{where}", "drought": f"A drought of {one['years']:.0f} years{where}",
                    "heat": f"Years of killing heat{where}, {-one['cooler']:.0f} degrees above the usual", "cold": f"Years of killing cold{where}, {one['cooler']:.0f} degrees below the usual",
                    "storms": f"Years of storms{where} such as no one here has known"}[one["kind"]]
            out.append((f"disaster {one['kind']}", f"{deed}. " + (f"{lost} of {entry['before']} species vanish" if lost > 0 else "No species is lost at once")))
        for was, now in zip(old.toll, new.toll):
            if was["again"] is None and now["again"]:
                names = {"rock": "the rock from space", "eruption": "the lava flood", "winter": "the dim years", "heat": "the great heat", "cold": "the great cold", "storms": "the storms"}
                out.append(("recovered", f"There are nearly as many species again as before ({now['before']}), {self._span(now['again'])} after {names.get(now['kind'], 'the drought')}. "
                                         f"At the lowest there were {now['least']}"))
        if abs(new.forced) >= 2:
            once("warming" if new.forced > 0 else "cooling", f"The planet is slowly being {'warmed' if new.forced > 0 else 'cooled'} from outside, as its settings ask")

    @staticmethod
    def _span(years):
        return f"{years / 1e6:.1f} million years" if years >= 1e6 else f"{round(years / 1000, -1 if years >= 1e5 else 0):.0f},000 years" if years >= 1000 else f"{years:.0f} years"

    def _rocks(self, old, new, once, out):
        """Rocks from space, and life that comes with stones from next door."""
        for rock in new.strikes[:1]:
            lost = new.struck_out - old.struck_out
            boils = rock["boiled"] >= max(1.0, old.ocean_depth) and old.ocean_depth > 0
            deed = (" and boils the whole sea away for a time" if boils else f" and boils the top {rock['boiled']:.0f} m of the sea" if rock["boiled"] >= 5 and old.ocean_depth > 0 else "")
            dark = "" if boils or not new.sunlight else f". Dust hides the sun for {rock['dark']:.0f} years"
            # Only the first of its kind, and those that end a large part of what lives; not every one in an age of many.
            share, since = lost / max(1, len(old.lineages)), (new.time - self.last_rock) / MYR
            much = len(old.lineages) >= 4 and (share >= 0.3 and since > 300 or share >= 0.75 and since > 100)
            kind = "impact deadly" if lost else "impact"
            if old.lineages and (rock.get("planned") or much or not new.lineages or (lost or rock["km"] >= 100) and kind not in self.seen):
                self.seen.add(kind)
                self.last_rock = new.time
                gone = f". {'Everything alive dies' if not new.lineages else f'{lost} of {len(old.lineages)} species vanish' if lost else 'No species is lost'}"
                out.append((kind, f"A rock {rock['km']:.0f} km across strikes{deed}{dark}{gone}"))
            elif rock["km"] >= 100 and not old.lineages:
                once("impact early", f"A rock {rock['km']:.0f} km across strikes{deed}")
        for one in new.landed:
            strange = one["tree"] not in self.trees
            if one["species"]:
                self.seen.add("life came")
                self.trees.add(one["tree"])
                founder = next((x for x in new.lineages + new.sleeping if x["id"] == one["species"]), None)
                if strange and old.lineages:
                    if founder:
                        self.actors.setdefault("strangers", dict(founder))
                    out.append(("strangers", f"A stone from {one['from']} brings living cells of another tree of life, and they find a place here"))
                else:
                    once("seeded" if strange else "relatives", f"A stone from {one['from']} brings living cells, and they find a place here", founder)
            elif strange:
                once("no place", f"Living cells arrive inside a stone from {one['from']}, but find nothing here to live on")
        self.trees |= {one["tree"] for one in new.lineages}
        shares = {}
        for one in new.lineages:
            shares[one["tree"]] = shares.get(one["tree"], 0.0) + sum(one["biomass"])
        before = {one["tree"] for one in old.lineages}
        if len(shares) > 1 or len(before) > 1:
            first = max(shares, key=shares.get, default=None)
            if first and first != self.leading and shares[first] > 0.6 * sum(shares.values()) and (not self.leading or (new.time - self.last_turn) / MYR > 100):
                self.last_turn = new.time
                if self.leading and first != self.told:
                    self.actors.setdefault("takeover", dict(max((x for x in new.lineages if x["tree"] == first), key=lambda x: sum(x["biomass"]))))
                    self.told = first
                    out.append(("takeover", f"The tree of life called {first} now makes up most of what lives here"))
                self.leading = first
            for tree in sorted(before - set(shares) - {one["tree"] for one in new.sleeping}):
                if shares and f"end of {tree}" not in self.seen:
                    self.seen.add(f"end of {tree}")
                    out.append(("tree ends", f"The last living species of the tree called {tree} is gone"))
        elif shares:
            self.leading = next(iter(shares))

    @staticmethod
    def _climate(old, new, once, out):
        if not new.band_temperatures:
            return
        warmth = f"{new.surface_temperature - 273.15:.0f} °C on average"
        facing = new.band_temperatures[-1] - new.band_temperatures[0] > 1       # bands run from a night side to a day side
        if new.freezes > old.freezes:
            out.append(("snowball", f"Ice spreads {'over the day side' if facing else 'to the equator'} and covers the whole planet, {warmth}"))
        if old.ice_cover >= 0.999 > new.ice_cover:
            aloft = min(new.co2, vapour_pressure("carbon_dioxide", min(new.band_temperatures)) / 1e5)      # the rest lies as frost
            out.append(("snowball ends", f"Volcanic carbon dioxide in the air has reached {aloft:.2g} bar and the ice melts, "
                                         f"{warmth}"))
        if new.openings > 0 and new.ice_cover >= 0.999:
            once("openings", f"Volcanoes under the ice keep holes in it open. Sunlight reaches the water in about one part "
                             f"in {float(f'{1 / new.openings:.1g}'):,.0f} of the planet")
        if old.openings > 0 == new.openings and new.ice_cover >= 0.999:
            once("openings close", "The last holes in the ice freeze shut")
        if new.tidal_power > new.radiogenic_power:
            once("kneaded", "The orbit has stretched so far that tides now heat the rock more than radioactivity does")
        if old.ice_cover < 0.01 <= new.ice_cover < 0.999:
            once("ice caps", f"Ice settles {'on the night side' if facing else 'at the poles'}, {warmth}")
        if old.surface_temperature < 647 < new.surface_temperature:
            once("steam", "The oceans boil. The air fills with steam and heat can no longer get out")
        if new.surface_temperature > 647 and new.water_lost == old.water_lost > 0:
            once("dry", "The last water is lost to space")

    @staticmethod
    def _air(old, new, once):
        for bar, kind, text in ((2e-6, "oxygen traces", "Oxygen that life gives off starts to stay in the air"),
                                (2e-3, "oxygen", "Oxygen passes one hundredth of today's amount on Earth"),
                                (0.1, "oxygen half", "Oxygen passes half of today's amount on Earth")):
            if old.oxygen < bar <= new.oxygen and (new.lineages or old.lineages):      # before life the books may leave a trace for a while
                once(kind, text)
        if new.lineages and new.methane >= 1e-4 > old.methane or old.methane >= 1e-4 and new.lineages and not old.lineages:
            once("methane", "Methane from life builds up in the air and helps to keep the planet warm")

    def _given(self, new, out):
        """A planet that begins with creatures: whatever they can already do is nobody's first."""
        first = [one["genome"] | {"home": home_of(one)} for one in new.lineages] + [one["genome"] | {"home": one["home"]} for one in new.waiting]
        shapes = [body(one) for one in first]
        widest = 2 * max(shape["body_radius"] for shape in shapes)
        out.append(("given", f"This planet is given {len(first)} species to start with, from germs to a creature {_metres(widest)} across. They did "
                             "not evolve here; what becomes of them is up to the simulation"))
        self.seen |= {"given", "life"}
        for one, shape in zip(first, shapes):
            across, dry = 2 * shape["body_radius"], one["home"] in DRY
            self.seen.add(f"settles {new.habitats[one['home']]['name']}")
            for part in one["parts"]:
                if part["kind"] == "reaction":
                    self.seen.add(f"feeds {reaction_text(part['donor'], part['acceptor'])}")
                elif part["kind"] == "light":
                    self.seen |= {"light", f"light {part['donor']}"}
            self.seen |= {kind for size, kind, _ in SIZES if across >= size}
            able = {"bodies": shape["cells"] >= 8, "roles": shape["roles"] > 0, "hunters": shape["mouth"] > 0, "land bodies": dry and across >= VISIBLE,
                    "large hunters": shape["mouth"] > 0 and across >= VISIBLE, "legs": dry and shape["legs"] > ecology.ENOUGH,
                    "arms": shape["grip"] > ecology.ENOUGH, "flight": dry and shape["wings"] > 0}
            self.seen |= {kind for kind, true in able.items() if true}

    def _life(self, old, new, once, out):
        if "given" not in self.seen and any("given" in one for one in new.lineages):
            self._given(new, out)
        if new.turned_away and old.waiting and not new.waiting:
            away = new.turned_away
            out.append(("turned away", f"{len(away)} of the given creatures found no living here: {', '.join(away)}"))
        before = {one["id"]: one for one in old.lineages}
        for one in new.lineages:
            if sum(one["biomass"]) < COMMON or not one["thrives"]:
                continue
            self._bodies(one, before.get(one["id"]) or before.get(one["parent"]), once, new)
            light, pair = main_light(one), main_reaction(one)
            if light and one["hunting"] < sum(one["energy"]):
                once("light", "The first species to live on sunlight", one)
                once(f"light {light[0]}", f"A species begins to live on {light_text(light[0])}", one)
                continue
            if pair and one["hunting"] < sum(one["energy"]):
                text = reaction_text(*pair)
                if "life" not in self.seen:
                    self.seen.add(f"feeds {text}")
                    once("life", f"The first living cells {'live here' if 'life came' in self.seen else 'appear at the vents. They live'} on {text}", one)
                once(f"feeds {text}", f"A species begins to live on {text}", one)
            if one["hunting"] > 0.5 * sum(one["energy"]):
                once("hunters", "A species begins to live mostly by swallowing others", one)
        for index, place in enumerate(h["name"] for h in new.habitats):
            before, after = living_in(old, index), living_in(new, index)
            if after >= COMMON and "life" in self.seen and index != 1:
                once(f"settles {place}", f"Life settles {'on' if index in DRY else 'in'} the {place}",
                     max(new.lineages, key=lambda one: one["biomass"][index]))
            if new.lineages and before > 0 and after == 0 and f"settles {place}" in self.seen | {"settles vents"}:
                once(f"leaves {place}", f"Life dies out {'on' if index in DRY else 'in'} the {place}")
        if old.lineages and not new.lineages:
            home = max(range(len(old.habitats)), key=lambda index: living_in(old, index))
            out.append(("life ends", f"The last living things die in the {old.habitats[home]['name']}"))
            self.seen.add("life ends")
        if new.lineages and not old.lineages and "life ends" in self.seen:
            out.append(("life again", "Life starts again from a new first cell"))

    def _ills(self, old, new, once, out):
        """Viruses and parasites: the first, leaps between hosts, plagues, and bodies that defend themselves."""
        hosts = {one["id"]: one for one in new.lineages + old.lineages}
        size = lambda one: _metres(2 * body(one["genome"])["body_radius"])
        for news in new.outbreaks:
            one, kind = news["strain"], news["strain"]["kind"]
            host = hosts.get(one.get("host"))
            if news["what"] == "gone" or not host:
                continue
            once(f"first {kind}", f"The first {kind}: it lives on a species {size(host)} across", host)
            giver = hosts.get(news.get("from"))
            if giver and f"first {kind}" in self.seen:
                once(f"leap {kind}", f"A {kind} leaps to a new host, from a species {size(giver)} across to one of {size(host)}", host)
        now = {one["id"]: sum(one["biomass"]) for one in new.lineages}
        for news in old.outbreaks:
            one = news["strain"]
            before = next((sum(x["biomass"]) for x in old.lineages if x["id"] == one.get("host")), 0.0)
            left = now.get(one.get("host"), 0.0)
            if news["what"] != "gone" and before > COMMON and left < 0.2 * before and body(hosts[one["host"]]["genome"])["cells"] >= 1000:
                fate = "nobody is left" if not left else f"{_percent(left / before)} are left"
                once("plague" if left else "plague fatal", f"A new {one['kind']} takes hold in a species {size(hosts[one['host']])} across. When the record next looks, {fate}", hosts[one["host"]])
        for one in new.lineages:
            if new.strains and body(one["genome"])["guard"] > 0.005 and sum(one["biomass"]) > COMMON and "given" not in one:
                once("guard", "The first species with defences against what gets inside it", one)

    @staticmethod
    def _bodies(one, earlier, once, state):
        """Turning points in size, and large bodies that change between water and land."""
        shape, home = body(one["genome"]), home_of(one)
        across = 2 * shape["body_radius"]
        if shape["cells"] >= 8:
            once("bodies", "Cells that stay together after dividing: the first bodies of eight or more", one)
            if shape["roles"] > ecology.DIVIDES:
                once("roles", "The first body whose cells divide the work among them", one)
        for size, kind, text in SIZES:
            if across >= size and shape["cells"] >= 1000:
                once(kind, text, one)
        place = state.habitats[home]
        if across > 2 * ecology.FILM and shape["wings"] and place.get("thick"):
            traits = ecology.arrays([one["genome"]])[2]
            if ecology.aloft(traits, 0, place["weight"], place["thick"])[0] > 0.5:
                once("flight", "The first body that flies", one)
                if home == CLOUDS:
                    once("never lands", "A creature that lives in the air and never lands", one)
        if across < VISIBLE or shape["cells"] < 1000:
            return
        if home in DRY and shape["legs"] > ecology.ENOUGH:
            once("legs", "The first body carried by stiff legs", one)
        if shape["grip"] > ecology.ENOUGH and one["hunting"] > sum(one["energy"]):
            once("arms", "The first hunter that holds its food with soft arms", one)
        if home in DRY:
            once("land bodies", "The first body on land that is large enough to see", one)
        if one["hunting"] > sum(one["energy"]):
            once("large hunters", "The first hunter large enough to see", one)
        if earlier and home_of(earlier) in DRY and home not in DRY and home != CLOUDS:
            once("back to sea", "A land creature's descendants return to the water", one)
