"""The chemicals life can trade in, and the energy in moving electrons between them.

A reaction is not a named metabolism. It is any donor paired with any acceptor; whether the pair pays
follows from the concentrations. Hydrogen with CO2 is what we call methanogenesis, methane with
sulphate is anaerobic methane oxidation, and so on, but the engine does not know those names.
"""

HYDROGEN, CARBON_DIOXIDE, METHANE, SULPHATE, SULPHIDE, ORGANIC, OXYGEN, PHOSPHATE, IRON = range(9)
WATER = -1        # as an electron donor: never runs out
NAMES = ["hydrogen", "carbon dioxide", "methane", "sulphate", "sulphide", "dead matter", "oxygen", "phosphate",
         "iron"]
COUNT = len(NAMES)

CARBON_PER_PHOSPHORUS = 106.0      # in living and dead matter
# How much oxygen each molecule would use up if it burned; used to check that no electrons go missing.
OXYGEN_NEED = [0.5, 0.0, 2.0, 0.0, 2.0, 1.0, -1.0, 0.0, 0.25]

# Donors: (chemical used, chemical left behind or -1, electrons per molecule, potential at pH 7 in volts)
DONORS = [
    (HYDROGEN, -1, 2, -0.414),
    (METHANE, CARBON_DIOXIDE, 8, -0.24),
    (SULPHIDE, SULPHATE, 8, -0.22),
    (ORGANIC, CARBON_DIOXIDE, 4, -0.43),
    (IRON, -1, 1, -0.26),            # leaves rust, which settles out
    (WATER, OXYGEN, 4, 0.82),        # the same step as the last acceptor, backwards
]
ACCEPTORS = [
    (CARBON_DIOXIDE, METHANE, 8, -0.24),
    (SULPHATE, SULPHIDE, 8, -0.22),
    (OXYGEN, -1, 4, 0.82),
]
