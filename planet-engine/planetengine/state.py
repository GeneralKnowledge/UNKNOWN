"""The shared world state.

Modules never call each other. Each one reads and writes this record, and says which fields it
writes, so any module can be swapped for a better one that writes the same fields.
Every field carries its unit and how far to trust it:

  calculated   follows from the stated physics and the planet's numbers
  modelled     comes from a simplified or calibrated rule
  speculative  depends heavily on an assumption nobody can check yet
"""

from dataclasses import dataclass, field, fields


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
    volcanic_flux: float = q("W/m2", "modelled", "The part of that heat which magma carries")
    eccentricity: float = q("", "modelled", "How far the orbit around a giant planet is from round, for a moon")
    tidal_power: float = q("W", "modelled", "Heat from being kneaded by the tides of a giant planet")
    lithosphere: float = q("m", "modelled", "Thickness of the stiff outer rock layer")
    melt_rate: float = q("m3/s", "modelled", "Magma produced in the mantle")
    mantle_melting: float = q("m3/s", "modelled", "Mantle rock that passes through melting and gives up its gases")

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

    openings: float = q("", "speculative", "Share of a global ice shell that volcanic heat keeps open or thinner than a metre")

    # Surface and atmosphere
    surface_temperature: float = q("K", "calculated", "Temperature of the visible surface")
    ice_top_temperature: float = q("K", "calculated", "Temperature of the water ice under any frost")
    pressure: float = q("Pa", "calculated", "Atmospheric pressure at the surface")
    gases: dict = field(default_factory=dict, metadata={
        "unit": "kg/m2", "trust": "calculated", "text": "Each gas still in the air"})
    frosts: dict = field(default_factory=dict, metadata={
        "unit": "kg/m2", "trust": "calculated", "text": "Each gas lying frozen on the ground"})

    # Climate, only for planets with a sun
    sunlight: float = q("W/m2", "calculated", "Sunlight at the planet's distance")
    band_temperatures: list = field(default_factory=list, metadata={
        "unit": "K", "trust": "modelled", "text": "Yearly mean temperature in bands of equal area, pole to pole"})
    band_lows: list = field(default_factory=list, metadata={
        "unit": "K", "trust": "modelled", "text": "Lowest temperature in each band as the light slowly comes and goes"})
    band_highs: list = field(default_factory=list, metadata={
        "unit": "K", "trust": "modelled", "text": "Highest temperature in each band as the light slowly comes and goes"})
    ice_cover: float = q("", "modelled", "Share of the surface under ice")
    hydrogen: float = q("bar", "modelled", "Hydrogen in air that is rich in it; 0 in ordinary air")
    hydrogen_moles: float = q("mol/m2", "modelled", "The same as an amount, counted only on planets that began with such air", -1.0)
    methane_moles: float = q("mol/m2", "modelled", "Methane in the air on such planets")
    air_weight: float = q("kg/mol", "modelled", "Mean weight of a mol of air rich in hydrogen; 0 in ordinary air")
    co2: float = q("bar", "modelled", "Carbon dioxide in the air, with any that lies frozen")
    outgassing: float = q("mol/yr", "modelled", "Carbon dioxide from volcanoes")
    land: float = q("", "modelled", "Share of the surface above water")
    high_temperature: float = q("K", "modelled", "Mean temperature of the high ground, the highest fifth of the land; 0 without land")
    high_pressure: float = q("bar", "modelled", "Pressure of the air on the high ground")
    floor_weathering: float = q("mol/yr", "modelled", "The part of weathering done by the sea floor")
    weathering: float = q("mol/yr", "modelled", "Carbon dioxide turned into rock")
    oxygen: float = q("bar", "speculative", "Oxygen in the air")
    methane: float = q("bar", "speculative", "Methane in the air")
    buried: float = q("mol/yr", "speculative", "Carbon of dead matter buried in the sea floor")
    old_carbon: float = q("mol", "speculative", "Carbon of dead matter held in rock")
    unburied: float = q("mol", "modelled", "Carbon counted as buried that ran out of carbon dioxide before the step was over")
    returned: float = q("mol/yr", "speculative", "Old carbon that heat and oxygen turn back to carbon dioxide")
    recycled: float = q("mol/yr", "speculative", "What of it really left the rock in the last step, some of whose years may not have been followed")
    water_lost: float = q("kg/m2", "speculative", "Water lost to space")
    freezes: int = q("", "modelled", "Times the planet has frozen over", 0)

    # Chemistry
    habitats: list = field(default_factory=list, metadata={
        "unit": "", "trust": "speculative", "text": "Places where life could be, and what reaches them"})
    overhead: list = field(default_factory=list, metadata={
        "unit": "mol", "trust": "modelled", "text": "Hydrogen and methane in air that no open water touches"})
    touched: str = q("", "modelled", "Which water touched the air in the last step, on planets with air rich in hydrogen", "")
    methane_carbon: float = q("mol", "speculative", "Carbon that went from CO2 to methane in such air in the last step")
    stocks: dict = field(default_factory=dict, metadata={
        "unit": "mol", "trust": "speculative", "text": "Dissolved chemicals in each habitat"})
    hydrogen_vents: float = q("mol/yr", "speculative", "Hydrogen from water reacting with fresh rock")
    hydrogen_radiolysis: float = q("mol/yr", "speculative", "Hydrogen from radioactivity splitting water in rock")
    chemical_power: float = q("W", "speculative", "Energy that hydrogen-eating microbes could draw on")

    forced: float = q("W/m2", "speculative", "Warming or cooling from outside, as the settings ask", 0.0)
    erupting: float = q("mol/yr", "speculative", "Carbon from a great eruption that is under way", 0.0)
    crises: list = field(default_factory=list, metadata={
        "unit": "", "trust": "speculative", "text": "Extreme weather and eruptions that began in the last step, and what each did"})
    strains: list = field(default_factory=list, metadata={
        "unit": "", "trust": "speculative", "text": "Viruses and parasites: what they fit, how harmful they are and which species they live on"})
    next_strain: int = q("", "speculative", "Number of the next strain", 1)
    outbreaks: list = field(default_factory=list, metadata={
        "unit": "", "trust": "speculative", "text": "Strains that appeared, leapt to another host or died out in the last step"})
    toll: list = field(default_factory=list, metadata={
        "unit": "", "trust": "speculative", "text": "Great disasters: species before and at the lowest, and the years until there were as many again"})
    strikes: list = field(default_factory=list, metadata={
        "unit": "", "trust": "speculative", "text": "Rocks of 10 km and more that fell in the last step, and what each did"})

    # Life
    arrivals: list = field(default_factory=list, metadata={
        "unit": "", "trust": "speculative", "text": "Living cells on their way here inside stones from a neighbouring planet"})
    landed: list = field(default_factory=list, metadata={
        "unit": "", "trust": "speculative", "text": "Those that arrived in the last step, and whether they took hold"})
    origins: int = q("", "speculative", "Times that life began here from nothing", 0)
    struck_out: int = q("", "speculative", "Species that rocks from space ended", 0)
    settled: dict = field(default_factory=dict, metadata={
        "unit": "mol", "trust": "speculative", "text": "Dissolved chemicals once life has had its share"})
    owed: float = field(default=0.0, metadata={
        "unit": "mol", "trust": "speculative", "text": "Oxygen that life on land and in the cold sea still has to take from air that had none left"})
    runoff: list = field(default_factory=list, metadata={
        "unit": "mol/yr", "trust": "speculative", "text": "Chemicals that rivers and life on land pass to the sea and air"})
    sent: dict = field(default_factory=dict, metadata={
        "unit": "mol/yr", "trust": "speculative", "text": "Chemicals that the cold sea gives to the deep, below zero for what it takes"})
    usual: list = field(default_factory=list, metadata={
        "unit": "mol", "trust": "speculative", "text": "What the lit water and the air above it held of each chemical through the last step, on average"})
    followed: float = field(default=1.0, metadata={
        "unit": "", "trust": "speculative", "text": "Share of the last step that life in the sea was followed through; nothing flowed in the rest"})
    rain: dict = field(default_factory=dict, metadata={
        "unit": "mol/yr", "trust": "speculative", "text": "Dead matter that sinks out of each habitat"})
    lineages: list = field(default_factory=list, metadata={
        "unit": "", "trust": "speculative", "text": "Every living species, its genome and where it lives"})
    waiting: list = field(default_factory=list, metadata={
        "unit": "", "trust": "speculative", "text": "Creatures given to this planet that have not found a living yet"})
    turned_away: list = field(default_factory=list, metadata={
        "unit": "", "trust": "speculative", "text": "Creatures given to this planet that never found a living"})
    sleeping: list = field(default_factory=list, metadata={
        "unit": "", "trust": "speculative", "text": "Species with no living cells left but some that sleep in mud"})
    fossils: list = field(default_factory=list, metadata={
        "unit": "", "trust": "speculative", "text": "Species that died out after lasting a while"})
    next_species: int = q("", "speculative", "Number the next species will get", 1)
    ancestry: list = field(default_factory=list, metadata={
        "unit": "", "trust": "speculative", "text": "Parent of every species that ever began, in order; 0 is none"})
    failed_origins: int = q("", "speculative", "First cells that could not live", 0)

    # Modules replace lists and dicts, never change them in place, so copies may share them.
    def to_dict(self):
        return {f.name: getattr(self, f.name) for f in fields(self)}

    @classmethod
    def from_dict(cls, values):
        return cls(**values)


def describe():
    """Unit, trust and meaning of every field, for the viewer and the docs."""
    return {f.name: dict(f.metadata) for f in fields(WorldState)}
