"""Checks on bodies of many cells: staying together is one step, sharing out the work another."""

from test_heights import MOSS, beast

from planetengine.life import ecology


def without_roles(genome):
    return {**genome, "parts": [p for p in genome["parts"] if p["kind"] != "roles"]}


def traits(genome):
    return ecology.arrays([genome])[2]


def test_a_single_cell_has_no_work_to_divide():
    cell = {**MOSS, "parts": [p for p in MOSS["parts"] if p["kind"] != "glue"]}
    assert ecology.divided(traits(cell), 0) == 0
    assert ecology.divided(traits(MOSS), 0) > 0.9 and ecology.divided(traits(without_roles(MOSS)), 0) < 1e-6


def test_folds_feed_a_body_only_where_cells_take_turns_at_the_surface():
    animal = beast(1e-2)
    shared, alike = (ecology.exchange_of(traits(x), 0) for x in (animal, without_roles(animal)))
    assert shared > 5 * alike


def test_a_colony_of_equals_cannot_swallow_what_is_larger_than_its_cells():
    prey = beast(1e-3)

    def bite(eater):
        pairs, _, both, _ = ecology.arrays([prey, eater])
        return ecology.facts_of(pairs, both, 298.0, 1.0, 1.0, 0.0, 0.0, 0.3, 40.0, ecology.np.zeros((3, 2)), ecology._DONOR)[1][1, 0].sum()
    whole = beast(1e-2)
    assert bite(whole) > 0 and bite(without_roles(whole)) < 1e-3 * bite(whole)


def test_dividing_the_work_has_its_price():
    """Cells that share with each other can be cheated. A guard keeps cheats down."""
    def deaths(genome):
        pairs, _, one, _ = ecology.arrays([genome])
        return ecology.facts_of(pairs, one, 298.0, 1.0, 12.0, 0.0, 0.0, 9.8, 40.0, ecology.np.zeros((3, 2)), ecology._DONOR)[0][0][4]
    animal = beast(1e-1)          # on land, where no current carries it off
    guarded = {**animal, "parts": animal["parts"] + [{"kind": "guard", "amount": 0.1}]}
    extra, held = (deaths(x) / deaths(without_roles(x)) - 1 for x in (animal, guarded))
    assert extra > 0.05 and held < extra / 4
    assert ecology.upkeep(traits(animal), 0, 40.0, 0.3)[1] > ecology.upkeep(traits(without_roles(animal)), 0, 40.0, 0.3)[1]
