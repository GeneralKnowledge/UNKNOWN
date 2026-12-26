"""The shared world state.

Modules never call each other. Each one reads and writes this record, and says which fields it
writes, so any module can be swapped for a better one that writes the same fields.
Every field carries its unit and how far to trust it:

  calculated   follows from the stated physics and the planet's numbers
  modelled     comes from a simplified or calibrated rule
  speculative  depends heavily on an assumption nobody can check yet
"""

from dataclasses import asdict, dataclass, field, fields


def q(unit, trust, text, default=0.0):
    return field(default=default, metadata={"unit": unit, "trust": trust, "text": text})


@dataclass
class WorldState:
    time: float = q("s", "calculated", "Time since the crust solidified and the ocean condensed")

    # Interior
    mantle_temperature: float = q("K", "modelled", "Mantle potential temperature")
    core_temperature: float = q("K", "modelled", "Temperature at the top of the core")
    radiogenic_power: float = q("W", "calculated", "Heat from radioactive decay")
    core_power: float = q("W", "modelled", "Heat passing from core to mantle")
    interior_power: float = q("W", "modelled", "Heat leaving the rock, including heat carried by magma")
    heat_flux: float = q("W/m2", "modelled", "Interior and tidal heat reaching the base of the water")
    lithosphere: float = q("m", "modelled", "Thickness of the stiff outer rock layer")
    melt_rate: float = q("m3/s", "modelled", "Magma produced in the mantle")

    # Water
    ice_mass: float = q("kg/m2", "modelled", "Ice shell, mass per area")
    ice_thickness: float = q("m", "modelled", "Ice shell thickness")
    ice_lid: float = q("m", "modelled", "Stiff upper part of the shell, which only conducts heat")
    ocean_depth: float = q("m", "modelled", "Depth of liquid water under the ice")
    deep_ice: float = q("m", "calculated", "High-pressure ice on the sea floor")
    ocean_temperature: float = q("K", "calculated", "Temperature where the ocean meets the ice")
    salinity: float = q("g/kg", "calculated", "Salt in the remaining liquid water")
    seafloor_pressure: float = q("Pa", "calculated", "Pressure at the top of the rock")
    ice_convecting: bool = q("", "modelled", "Whether warm ice churns under a stiff lid", False)

    # Surface and atmosphere
    surface_temperature: float = q("K", "calculated", "Temperature of the visible surface")
    ice_top_temperature: float = q("K", "calculated", "Temperature of the water ice under any frost")
    pressure: float = q("Pa", "calculated", "Atmospheric pressure at the surface")
    gases: dict = field(default_factory=dict, metadata={
        "unit": "kg/m2", "trust": "calculated", "text": "Each gas still in the air"})
    frosts: dict = field(default_factory=dict, metadata={
        "unit": "kg/m2", "trust": "calculated", "text": "Each gas lying frozen on the ground"})

    # Chemistry
    hydrogen_vents: float = q("mol/yr", "speculative", "Hydrogen from water reacting with fresh rock")
    hydrogen_radiolysis: float = q("mol/yr", "speculative", "Hydrogen from radioactivity splitting water in rock")
    chemical_power: float = q("W", "speculative", "Energy that hydrogen-eating microbes could draw on")

    def to_dict(self):
        return asdict(self)

    @classmethod
    def from_dict(cls, values):
        return cls(**values)


def describe():
    """Unit, trust and meaning of every field, for the viewer and the docs."""
    return {f.name: dict(f.metadata) for f in fields(WorldState)}
