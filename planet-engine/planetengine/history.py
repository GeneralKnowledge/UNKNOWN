"""Planetary History: notices turning points by comparing the state before and after each step."""

from .life.genome import body, reaction_text
from .modules.chemistry import HABITATS


def _km(metres):
    return f"{metres / 1000:.3g} km"


def _percent(share):
    return "less than 1%" if share < 0.01 else f"{share:.0%}"


COMMON = 1e4      # mol of carbon, enough of a species or a habitat's life to be worth noting


def living_in(state, index):
    return sum(one["biomass"][index] for one in state.lineages)


def main_reaction(one):
    """(donor, acceptor) that gives this species most of its energy, or None."""
    reactions = [part for part in one["genome"]["parts"] if part["kind"] == "reaction"]
    best = max(range(len(reactions)), key=lambda k: one["energy"][k], default=None)
    return None if best is None or one["energy"][best] <= 0 else (reactions[best]["donor"], reactions[best]["acceptor"])


class Historian:
    """Writes events only from what the simulation did. Each kind of event has one rule below."""

    def __init__(self):
        self.seen = set()

    def look(self, old, new):
        """Events between two states, as (kind, text)."""
        out = []

        def once(kind, text):
            if kind not in self.seen:
                self.seen.add(kind)
                out.append((kind, text))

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
        if new.ice_thickness > 0 and new.ocean_depth > 0 and not new.band_temperatures:
            once("ice", f"Ice has closed over the ocean; the surface is at {new.surface_temperature - 273.15:.0f} °C")
        for km in (1, 10, 50):
            if old.ice_thickness < km * 1000 <= new.ice_thickness:
                once(f"ice {km}", f"The ice shell is {km} km thick")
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
            once("thawed", "Liquid water returns under the ice")
        self._climate(old, new, once, out)
        self._life(old, new, once, out)
        return out

    @staticmethod
    def _climate(old, new, once, out):
        if not new.band_temperatures:
            return
        warmth = f"{new.surface_temperature - 273.15:.0f} °C on average"
        if new.freezes > old.freezes:
            out.append(("snowball", f"Ice spreads to the equator and covers the whole planet, {warmth}"))
        if old.ice_cover >= 0.999 > new.ice_cover:
            out.append(("snowball ends", f"Volcanic carbon dioxide has built up to {new.co2:.2g} bar and the ice melts, "
                                         f"{warmth}"))
        if old.ice_cover < 0.01 <= new.ice_cover < 0.999:
            once("ice caps", f"Ice settles at the poles, {warmth}")
        if old.surface_temperature < 647 < new.surface_temperature:
            once("steam", "The oceans boil. The air fills with steam and heat can no longer get out")
        if new.surface_temperature > 647 and new.water_lost == old.water_lost > 0:
            once("dry", "The last water is lost to space")

    def _life(self, old, new, once, out):
        for one in new.lineages:
            if sum(one["biomass"]) < COMMON or not one["thrives"]:
                continue
            pair = main_reaction(one)
            if pair and one["hunting"] < sum(one["energy"]):
                text = reaction_text(*pair)
                if "life" not in self.seen:
                    self.seen.add(f"feeds {text}")
                    once("life", f"The first living cells appear at the vents. They live on {text}")
                once(f"feeds {text}", f"A species begins to live on {text}")
            if one["hunting"] > 0.5 * sum(one["energy"]):
                once("hunters", "A species begins to live mostly by swallowing others")
            if body(one["genome"])["cells"] >= 8:
                once("bodies", "Cells that stay together after dividing: the first bodies of eight or more")
        for index, place in enumerate(HABITATS):
            before, after = living_in(old, index), living_in(new, index)
            if after >= COMMON and "life" in self.seen and index != 1:
                once(f"settles {place}", f"Life settles in the {place}")
            if new.lineages and before > 0 and after == 0 and f"settles {place}" in self.seen | {"settles vents"}:
                once(f"leaves {place}", f"Life dies out in the {place}")
        if old.lineages and not new.lineages:
            home = max(range(len(HABITATS)), key=lambda index: living_in(old, index))
            out.append(("life ends", f"The last living things die in the {HABITATS[home]}"))
            self.seen.add("life ends")
        if new.lineages and not old.lineages and "life ends" in self.seen:
            out.append(("life again", "Life starts again from a new first cell"))
