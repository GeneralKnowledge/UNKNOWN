"""Planetary History: notices turning points by comparing the state before and after each step."""


def _km(metres):
    return f"{metres / 1000:.3g} km"


def _percent(share):
    return "less than 1%" if share < 0.01 else f"{share:.0%}"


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
                 if new.ocean_depth else "The crust is solid and dry")
            if new.melt_rate > 0:
                once("volcanoes", "Volcanoes are active")
            if new.deep_ice > 0:
                once("sealed", "Dense ice already covers the sea floor and keeps the ocean off the rock")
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
        if new.ice_thickness > 0 and new.ocean_depth > 0:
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
        if old.ocean_depth > 0 and new.ocean_depth == 0:
            once("frozen", "The last of the ocean freezes")
        if old.ocean_depth == 0 < new.ocean_depth:
            once("thawed", "Liquid water returns under the ice")
        return out
