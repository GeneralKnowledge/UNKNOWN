"""Turns a request in plain words into a planet: python -m laboratory ask "a dark planet with thick air and strong volcanoes"

Only fixed phrases are understood, on purpose: each one maps to settings that can be read below, so the answer can say
exactly what it assumed. What the engine cannot do yet is named, never quietly left out.
"""

import random
import re

from . import scenarios

# phrase, settings it stands for, what is assumed
MEANS = [
    (r"without (a |any )?(sun|star|sunlight|light)|no (sun|star|sunlight)|rogue|dark|starless", {"orbit": {"type": "rogue"}}, "No sunlight is read as no star at all"),
    (r"(thick|dense|insulating|heavy) (insulating )?(air|atmosphere)", {"atmosphere": {"pressure_bar": 15.0}}, "Thick air is read as 15 bar"),
    (r"thin (air|atmosphere)", {"atmosphere": {"pressure_bar": 0.2}}, "Thin air is read as 0.2 bar"),
    (r"geotherm|volcan|hot (rock|interior)|active (rock|interior|geology)", {"interior": {"tectonic_activity": "high", "radiogenic_heat": 2.5, "primordial_heat": 1.0}},
     "Strong heat from below is read as moving plates, a hot start and 2.5 times Earth's radioactivity"),
    (r"quiet|dead (rock|interior)|no volcan", {"interior": {"tectonic_activity": "none", "radiogenic_heat": 0.4}}, "A quiet interior is read as no moving plates and 0.4 times Earth's radioactivity"),
    (r"low gravity|small|light planet", {"physical": {"mass_earth": 0.25}}, "Low gravity is read as a quarter of Earth's mass"),
    (r"high gravity|heavy planet|super.?earth|large planet", {"physical": {"mass_earth": 3.5}}, "High gravity is read as 3.5 times Earth's mass"),
    (r"no land|all water|water world|endless ocean|only (water|ocean)|global ocean", {"hydrosphere": {"ocean_depth_km": 15.0}}, "No land is read as water 15 km deep"),
    (r"island|little land|few land", {"hydrosphere": {"ocean_depth_km": 3.7}}, "Islands are read as water that covers about 97% of an Earth-sized planet"),
    (r"desert|\bdry\b|little water|small seas", {"hydrosphere": {"ocean_depth_km": 0.5}}, "Dry is read as water 0.5 km deep if spread evenly"),
    (r"\bice\b|\bicy\b|frozen|cold", {"orbit": {"stellar_distance": 2.5}}, "Cold is read as 2.5 times Earth's distance from a sun like ours"),
    (r"\bhot\b(?! rock| interior)|scorch|close to (its|the|a) (sun|star)", {"orbit": {"stellar_distance": 0.85}}, "Hot is read as 0.85 of Earth's distance from its sun"),
    (r"mountain|rugged|steep|\bpeaks?\b", {"physical": {"relief": 2.5}}, "Mountains are read as land 2.5 times as rugged as Earth's"),
    (r"\bflat\b|\bplains?\b", {"physical": {"relief": 0.3}}, "Flat is read as land 0.3 times as rugged as Earth's"),
    (r"moon of|\bmoon\b|\btidal\b(?! lock)|kneaded", {"orbit": {"type": "star", "moon_of": {"mass_jupiter": 1.0, "distance_km": 1200000, "eccentricity": [0.003, 0.08], "cycle_years": 3e8}}},
     "A moon is read as one that circles a planet like Jupiter at 1.2 million km, on an orbit that is uneven by up to 8%"),
    (r"short.?lived star|bright star|heavy star", {"orbit": {"star_mass": 1.3, "stellar_distance": 1.8}}, "A bright star is read as 1.3 times our sun's mass"),
    (r"two (suns|stars)|binary|double star", {"orbit": {"star_mass": 0.85, "second_star": {"mass": 0.8, "separation": 0.2, "eccentricity": 0.2}}},
     "Two suns are read as a close pair of 0.85 and 0.8 times our sun's mass, with the planet circling both"),
    (r"three (suns|stars)|trinary|triple", {"orbit": {"star_mass": 0.8, "second_star": {"mass": 0.7, "separation": 0.2, "eccentricity": 0.2},
                                                      "third_star": {"mass": 1.1, "separation": 14.0, "eccentricity": 0.5}}},
     "Three suns are read as a close pair that the planet circles, and a third star that comes near every few decades"),
    (r"one face|same (side|face)|tidally locked|locked|(always|eternal|endless|permanent) (day|night)|night side|day side|red dwarf|dim star",
     {"orbit": {"star_mass": 0.2, "stellar_distance": 0.071, "one_face": True}}, "One face to the star is read as a planet close to a red dwarf of a fifth of our sun's mass"),
    (r"twin|second planet|neighbou?r|two planets|next door", {"orbit": {"impacts": 3.0}, "neighbour": {"orbit": {"stellar_distance": 1.3}, "share": 0.04}},
     "A twin is read as a second planet at 1.3 times Earth's distance from the sun, with 4% of the stones thrown off either one landing on the other"),
    (r"asteroid|impact|bombard|collision|foreign life|meteor", {"orbit": {"impacts": 5.0}}, "Impacts are read as five times as many rocks from space as Earth gets"),
    (r"full of life|already (alive|living|has life)|living planet|complex life|animals|creatures from the start|dinosaurs?",
     {"biology": {"founders": True, "viruses": True}, "atmosphere": {"pressure_bar": 1.0, "oxygen": 0.21, "carbon_dioxide": 0.0005}, "simulation": {"duration_years": 2e8}},
     "A planet full of life starts with about twenty kinds of creatures, from germs to animals of over a metre, in air like ours, and is followed for 200 million years"),
    (r"virus|disease|plague|germs|parasite", {"biology": {"viruses": True}}, "Viruses and parasites can arise"),
    (r"extinction|disaster|catastroph|eruption|supervolcano", {"disasters": {"eruptions": 5.0, "weather": 5.0}}, "Disasters are read as five times as many floods of lava and years of extreme weather as assumed for Earth"),
    (r"extreme weather|storm|hurricane|drought", {"disasters": {"weather": 20.0}}, "Extreme weather is read as twenty times the usual number of catastrophes"),
    (r"climate (change|swing)|slow(ly)? (warm|cool|chang)|ice ages?", {"disasters": {"swing": {"watts": 10.0, "period_years": 2e7}}},
     "A changing climate is read as a slow swing of 10 W/m2 up and down every 20 million years"),
    (r"loses? (its|the) (star|sun)|ejected|(star|sun) (is|gets) lost", {"orbit": {"star_leaves_after_years": 2.5e9}}, "The star is taken to be lost after 2.5 billion years"),
]
# What is asked for now and then, and what it needs first.
# Air that keeps heat in by itself: without a star it takes hundreds of bar of hydrogen, with one far less.
BLANKET = r"hydrogen|insulating"
IN_THE_DARK = ({"atmosphere": {"pressure_bar": 500.0, "hydrogen": 0.95, "carbon_dioxide": 0.01}}, "Air that holds heat in without a star is read as 500 bar, nearly all hydrogen")
UNDER_A_SUN = ({"orbit": {"stellar_distance": 4.0}, "atmosphere": {"pressure_bar": 10.0, "hydrogen": 0.9, "carbon_dioxide": 0.05}},
               "Air that holds much heat in is read as 10 bar, most of it hydrogen, four times as far from the sun as Earth")
PLAIN = {"physical": {"mass_earth": 1.0}, "orbit": {"type": "star", "star_mass": 1.0, "stellar_distance": 1.0},
         "interior": {"tectonic_activity": "moderate", "radiogenic_heat": 1.0}, "atmosphere": {"pressure_bar": 1.5, "carbon_dioxide": 0.2}, "hydrosphere": {"ocean_depth_km": 3.0}}


def understand(words):
    """{spec, assumed, not_yet, refused}: a planet that fits the words, or the reason why there is none."""
    said, spec, assumed, not_yet = words.lower(), PLAIN, [], []
    for pattern, settings, note in MEANS:
        if re.search(pattern, said):
            spec = scenarios.merged(spec, settings)
            assumed.append(note)
    if spec["orbit"]["type"] == "rogue":
        spec["orbit"] = {"type": "rogue"}
        if spec.pop("disasters", None):
            assumed = [line for line in assumed if not re.match("Disasters|Extreme weather|A changing climate", line)]
            not_yet.append("disasters on a planet without a star: they work through sunlight, weather and air")
    if re.search(BLANKET, said):
        settings, note = IN_THE_DARK if spec["orbit"]["type"] == "rogue" else UNDER_A_SUN
        spec = scenarios.merged(spec, settings)
        assumed = [line for line in assumed if not line.startswith("Thick air")] + [note]
    if re.search(r"\bfly|flying|flight|wings", said):
        assumed.append("Whether anything flies is up to evolution. Thick air and low gravity make it easier" + ("" if re.search(r"gravity|thick|dense", said) else "; this planet was not given either"))
    if not assumed:
        return {"spec": None, "assumed": [], "not_yet": not_yet, "refused": "none of these words match a setting; try sun, air, gravity, water, ice, moon or volcanoes"}
    if not re.search(r"land|water|ocean|sea|island|desert|dry", said):
        assumed.append("Nothing was said about water, so it is 3 km deep if spread evenly")
    spec = scenarios.roll({"planet": spec}, random.Random(0))
    return {"spec": spec, "assumed": assumed, "not_yet": not_yet, "refused": scenarios.refusal(spec)}
