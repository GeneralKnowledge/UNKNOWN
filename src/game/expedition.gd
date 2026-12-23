class_name Expedition
extends Node3D
## The reason to be down there. A survey that somebody left half done, two older
## expeditions that nobody told you about, and what you have written down.

signal changed

## room: [what it is called, what you write under it]
const STATIONS := {
	"mouth": ["The Mouth", "Foot of the entrance rope. The draught goes in, not out."],
	"names": ["The Names", "Every wall is covered. Hundreds of names, one handwriting."],
	"bellows": ["The Bellows", "The draught turns round every eleven seconds."],
	"ribs": ["The Ribs", "Flowstone, curved, in pairs. We agreed to call it flowstone."],
	"balcony": ["The Balcony", "The floor stops here. A dropped stone takes two seconds."],
	"office": ["The Office", "The 1968 party had chairs down here. Five people, six chairs."],
	"crystal": ["The Stalls", "All the crystals lean the same way. It is not down."],
	"brink": ["The Brink", "Good rope, already rigged. Nobody remembers rigging it."],
	"wade": ["The Wade", "Chest deep, and as warm as you are."],
	"sump": ["The Sump", "The level goes up and down a little. Not with the rain."],
	"old camp": ["Camp, 1911", "Four beds, made. The boots are in order of size."],
	"drain": ["The Drain", "It takes the water down and brings the singing up."],
	"chasm": ["The Void", "Too big for the torch. Something has worn a path across it."],
	"fossil": ["The Fossils", "There is already a station here. It is in your handwriting."],
	"roost": ["The Roost", "Handprints on the roof. The dust on the floor is not disturbed."],
	"pasture": ["The Pasture", "Whatever grows here is being eaten, evenly, by something tidy."],
	"diggings": ["The Diggings", "The soil is thrown outwards. They were not digging down."],
	"lair": ["The Long Room", "Polished smooth to shoulder height. On both sides."],
	"camp": ["Our camp", "I know where everything is. I have never been here."],
	"cathedral": ["The Cavern", "The singing is not an echo. An echo would be behind it."],
	"station": ["The Station", "Still has power. The nearest cable ends eleven miles away."],
	"nest": ["The Nest", "No rock left to put a pole in."],
	"maw": ["The Doors", "Nothing further to survey. I think it has been surveying us."],
}
const NOTES := {
	"mouth": "Their book stops after four stations.\n\nWherever they left a striped pole, take a station and write it up. Look for ways on. The survey office wants it closed off by Friday.\n\nIgnore the noise. It is wind.",
	"names": "11 May\n\nTom found his own name on the wall by the left passage.\n\nHe says it is a common enough name. He has stopped looking at the walls.",
	"office": "14 MARCH 1968\n\nInes reports the sound is in tune. Not nearly in tune. Asked her in tune with what and she hummed it.\n\nIt was the one my mother used to hum.",
	"ribs": "Core sample 6\n\nCalcium phosphate. That is not a rock.\n\nSample 7, same drill, same hole, next morning: hole has closed.",
	"balcony": "Heard it go by underneath again. I counted feet for a full minute, then I stopped because they were in step with my counting.\n\nWe need the other rope if anyone is going down here. The 1911 lot had one.",
	"old": "9th October, 1911\n\nIt is agreed the voices are not a natural effect. Mr Calloway wishes to go on. Ines wishes to go on. I find I do too, and I cannot say who first proposed it.\n\nWe shall leave the boots, as we shall not want them.",
	"drain": "They all walk towards it. The ones that crawl, the ones that dig, all of them. They stop when it swells and turn their heads.\n\nI thought it was calling us. It isn't calling. They're just the ones who came when it was other people.",
	"fossil": "Hand, human, adult, left. In limestone.\n\nThe limestone is three hundred million years old.\n\nIt has the scar on the thumb. I have been keeping mine in my pocket.",
	"pasture": "They don't mind us. That's what frightens Tom.\n\nThe tall ones will hold a hand up if you do. The digging ones only want you off the nest. Stand still, turn the light away, and most of them get on with it.",
	"lair": "Not everything down here is it. I had that wrong. They live here, the way things live on a whale.",
}
## [room, where, title, what you make of it, what it looks like]
const FINDS := [
	["names", Vector3(1.6, 0, -1.8), "A helmet", "The name inside has been scratched out and written again, four times. It is the same name.", "helmet"],
	["bellows", Vector3(-1.2, 0, 0.6), "A torn ribbon", "Tied to a stone to show the draught. It points in, then it points out, then it points in.", "ribbon"],
	["office", Vector3(-3.0, 0, 1.4), "The 1968 ledger", "Wages for five. In April it is wages for six. Nobody has queried it.", "ledger"],
	["crystal", Vector3(2.2, 0, -1.6), "A tuning fork", "You strike it, and the crystals carry on after you have stopped it with your hand.", "fork"],
	["old camp", Vector3(1.8, 0, 1.2), "Four pairs of boots", "Set out in order of size. A fifth space has been left at the end. It is about yours.", "boots"],
	["fossil", Vector3(0, 0, 0), "A hand in the limestone", "Adult, left. It has bitten its nails.", "hand"],
	["roost", Vector3(-2.0, 0, 1.5), "Shed skin", "It has come off in one piece, like a glove. It has pockets.", "skin"],
	["diggings", Vector3(2.4, 0, -1.2), "Teeth, sorted", "By size, on a flat stone. Some of them have fillings.", "teeth"],
	["pasture", Vector3(-3.6, 0, -2.4), "A survey pole, eaten", "Only the white bands.", "pole"],
	["lair", Vector3(2.6, 0, 1.4), "A wristwatch", "Still going. It is right.", "watch"],
]
## Coiled ropes that can be picked up.
const ROPES := {"old camp": Vector3(-2.0, 0, 1.6), "roost": Vector3(2.6, 0, -1.4)}
const SAVE := "user://survey.json"
const REACH := 2.3

var stage: Descent
var done: Array = []          ## rooms surveyed, in order
var found: Array = []         ## titles of finds
var taken: Array = []         ## rooms whose rope has been picked up
var ropes := 0
var _poles := {}              ## room -> foot of the pole
var _finds: Array = []        ## [position, index]
var _coils := {}              ## room -> node


static func saved() -> bool:
	return FileAccess.file_exists(SAVE)


func setup(p_stage: Descent) -> void:
	stage = p_stage
	var props := stage.props
	var l := stage.cave.layout
	for r: String in STATIONS:
		_poles[r] = props.pole(_clear(l.at(r), r))
	for i in FINDS.size():
		var f: Array = FINDS[i]
		_finds.append([_lay(f, l.at(f[0]) + f[1]), i])
	for r: String in ROPES:
		_coils[r] = props.coil(l.at(r) + ROPES[r])
	for d in l.pitches:
		if d.rigged:
			props.rope(d)
	_older_people(props, l)


## Somewhere to be put down in a room, with a floor under it.
func landing(r: String) -> Vector3:
	return _poles[r] + Vector3.UP if _poles.has(r) else stage.cave.layout.at(r)


## Not in the middle, where people walk, and not over a hole.
func _clear(at: Vector3, r: String) -> Vector3:
	var cave := stage.cave
	for k in 12:
		var p := at + Vector3(1.3 + 0.12 * k, 0, 0).rotated(Vector3.UP, 0.9 * k + r.length())
		if cave.dist(p) > 0.4 and cave.sees(at, p) and not stage.over_a_drop(p) and cave.trace(p, Vector3.DOWN, 4.0) < 3.0:
			return p
	return at


func _lay(f: Array, at: Vector3) -> Vector3:
	var props := stage.props
	var cave := stage.cave
	while cave.dist(at) < 0.3 and at.distance_to(cave.layout.at(f[0])) > 0.3:
		at = at.lerp(cave.layout.at(f[0]), 0.3)
	var n := props.ground(at)
	var pale := props.paint(Color(0.62, 0.58, 0.48), 0.0, 0.3)
	var steel := props.paint(Color(0.45, 0.45, 0.42), 1.0, 0.3)
	match f[4]:
		"helmet": props.helmet(at, 0.7)
		"ledger": props.ledger(at, 0.4)
		"boots": props.boots(at, 0.2, 4)
		"ribbon":
			props.rod(n, Vector3.ZERO, Vector3(0, 0.9, 0), 0.01, steel)
			props.box(n, Vector3(0.34, 0.05, 0.004), props.paint(Color(0.55, 0.05, 0.04), 0.0, 0.3), Vector3(0.17, 0.86, 0), Vector3(0.2, 0.3, -0.3))
		"fork":
			for s in [-0.018, 0.018]:
				props.rod(n, Vector3(s, 0.03, -0.09), Vector3(s, 0.03, 0.06), 0.006, steel)
			props.rod(n, Vector3(0, 0.03, 0.06), Vector3(0, 0.03, 0.14), 0.007, steel)
		"skin":
			var c := CapsuleMesh.new()
			c.radius = 0.26
			c.height = 1.6
			var mi := props.add(n, c, Tissue.material("hand"), Vector3(0, 0.02, 0), Vector3(PI / 2, 0.4, 0))
			mi.scale.z = 0.12
			mi.material_override = props.paint(Color(0.42, 0.34, 0.27), 0.0, 0.5)
		"teeth":
			for i in 22:
				props.box(n, Vector3(0.012, 0.014, 0.012) * (0.6 + i * 0.04), pale, Vector3((i % 11) * 0.03 - 0.16, 0.03, (i / 11) * 0.05))
		"pole":
			for i in 3:
				props.rod(n, Vector3(i * 0.3, 0.03, i * 0.11), Vector3(i * 0.3 + 0.22, 0.03, i * 0.11 + 0.05), 0.017, pale)
		"watch":
			props.box(n, Vector3(0.04, 0.012, 0.04), steel, Vector3(0, 0.03, 0))
			props.box(n, Vector3(0.02, 0.006, 0.2), props.paint(Color(0.08, 0.05, 0.03), 0.0, 0.5), Vector3(0, 0.02, 0))
		"hand":
			# In the wall, at the height you would lean on.
			n.queue_free()
			return _stone_hand(at)
	return n.position


func _stone_hand(from: Vector3) -> Vector3:
	var cave := stage.cave
	var dir := Vector3(-0.8, 0.0, 0.6).normalized()
	var p := cave.to_surface(from + dir * cave.trace(from, dir, 14.0))
	var s := cave.probe(p + (from - p).normalized() * 0.2)
	var n := Vector3(s.x, s.y, s.z)
	var y := (Vector3.UP - n * n.y).normalized().rotated(n, 0.4)
	var rock := Tissue.material("rock")
	rock.set_shader_parameter("dressing", 1.0)
	var view := PartRenderer.new()
	view.setup(MeshForge.hand(), "hand", 1, 3)
	view.put(0, Basis(y.cross(n), y, n) * Basis.from_scale(Vector3.ONE * 0.2), p - n * 0.005, 0.12, 0.35, 0.0, 0.0)
	view.upload(AABB(p - Vector3.ONE, Vector3.ONE * 2))
	add_child(view)
	return p


func _older_people(props: Props, l: CaveLayout) -> void:
	# 1968. They meant to stay.
	var o := l.at("office")
	props.table(o + Vector3(-3.0, 0, 1.4), 0.4)
	props.table(o + Vector3(1.8, 0, 2.6), -0.3)
	for q: Array in [[Vector3(-2.7, 0, 2.2), 0.4], [Vector3(-3.6, 0, 0.6), 3.3], [Vector3(1.6, 0, 3.2), -0.3], [Vector3(2.6, 0, 1.9), 2.7], [Vector3(-0.6, 0, -2.6), 0.0], [Vector3(-1.5, 0, -2.7), 0.1]]:
		props.chair(o + q[0], q[1])
	props.rack(o + Vector3(3.6, 0, -1.6), -1.4)
	props.crate(o + Vector3(3.4, 0, 0.6), 0.2)
	props.lantern(o + Vector3(0.6, 0, 1.6), Lamp.make(Lamp.Kind.FAILING, Color(1.0, 0.80, 0.45), 1.2, 9.0))
	# 1911. They did not.
	var c := l.at("old camp")
	for k in 4:
		props.bedroll(c + Vector3(-1.8 + k * 0.95, 0, -2.0), 0.02 * k)
	props.tent(c + Vector3(-3.0, 0, 0.4), 1.6, 0.35)
	props.crate(c + Vector3(3.0, 0, -0.6), 0.5, 0.5)
	# Off the floor, or the beds cut its light into a strip.
	props.crate(c + Vector3(0.3, 0, 0.5), 0.3, 0.7)
	props.lantern(c + Vector3(0.3, 0, 0.5), Lamp.make(Lamp.Kind.FAILING, Color(1.0, 0.66, 0.28), 0.9, 8.0), 0.53)
	# The way in.
	var m := l.at("mouth")
	var up := m + Vector3.UP * stage.cave.trace(m, Vector3.UP, 20.0)
	props.rod(props, m + Vector3.DOWN * 1.2, up, 0.012, props.paint(Color(0.55, 0.50, 0.36), 0.0, 0.35))
	props.crate(m + Vector3(-1.8, 0, 1.4), 0.7)
	props.lantern(m + Vector3(-0.9, 0, 1.7), Lamp.make(Lamp.Kind.STEADY, Color(1.0, 0.86, 0.60), 1.3, 9.0))
	props.helmet(m + Vector3(-1.2, 0, 0.8), 2.0)
	# Names, all the way round, and higher than anyone could reach.
	var n := l.at("names")
	var who := ["INES", "T. CALLOWAY", "Tom", "ines marsh", "A. Dunmore", "TOM", "Calloway", "I.M.", "Ruth", "E. Fane", "Ines", "tom c", "R. Dunmore", "INES", "Fane", "Ruth"]
	for k in 130:
		var slope := -0.35 + 1.1 * k / 130.0
		props.writing(n, Vector3(cos(k * 2.39996), slope, sin(k * 2.39996)).normalized(), who[(k * 7 + k / 5) % who.size()], 0.07 + 0.09 * pow(fposmod(k * 0.377, 1.0), 2.0))
	props.writing(l.at("fossil") + Vector3(0, 0.1, 0), Vector3(0.7, 0.0, -0.7), "STN 14\nall as before", 0.13)
	props.tally(l.at("balcony"), Vector3(-0.4, 0.05, 0.9).normalized(), 60)
	# Crystals lean towards the singing, wherever down is.
	var x := l.at("crystal")
	props.crystals(x + Vector3.UP, 6.5, x.direction_to(l.at("hall")), 420)
	var rock := Tissue.material("rock")
	rock.set_shader_parameter("dressing", 1.0)
	var r := l.at("ribs")
	props.ribs(r + Vector3(4.5, 0, 4.0), r + Vector3(-4.5, 0, -4.0), 7, rock)


# --- Doing it ------------------------------------------------------------------------------

## What the player could do from here, as [verb, what to call]. Empty if nothing.
func offer(at: Vector3) -> Array:
	var feet := at + Vector3.DOWN
	for r: String in _coils:
		if _coils[r] and _coils[r].position.distance_to(feet) < REACH:
			return ["take the rope", _take.bind(r)]
	for r: String in _poles:
		if not r in done and _poles[r].distance_to(feet) < REACH:
			return ["take a station", survey.bind(r)]
	for f: Array in _finds:
		if not FINDS[f[1]][2] in found and f[0].distance_to(feet) < REACH:
			return ["look closer", _look.bind(f[1])]
	for d in stage.cave.layout.pitches:
		for end: Vector3 in [d.top, d.bottom]:
			if end.distance_to(feet) < REACH + 0.6 or d.line.distance_to(Vector3(at.x, d.line.y, at.z)) < 1.6 and feet.y < d.bottom.y + 2.5 and feet.y > d.bottom.y - 2.5:
				if d.rigged:
					return ["climb down" if end == d.top and feet.y > d.bottom.y + 4.0 else "climb up", _climb.bind(d)]
				if ropes > 0 and end == d.top:
					return ["fix your rope here", _rig.bind(d)]
	return []


## A long way down, and nothing to do it with.
func warning(at: Vector3) -> String:
	for d in stage.cave.layout.pitches:
		if not d.rigged and ropes == 0 and d.top.distance_to(at + Vector3.DOWN) < 3.0:
			return "It goes on, a long way below. You would need a rope."
	return ""


func survey(r: String) -> void:
	done.append(r)
	stage.acoustics.play("scrape", _poles[r], -20.0, 1.9)
	stage.hud.say("%s. %s" % [STATIONS[r][0], STATIONS[r][1]], 9.0)
	_note()


func _look(i: int) -> void:
	found.append(FINDS[i][2])
	stage.hud.say("%s. %s" % [FINDS[i][2], FINDS[i][3]], 10.0)
	if FINDS[i][4] == "fork":
		stage.acoustics.play("spark", stage.observer.camera.position, -14.0, 0.5)
		Life.swell = 1.0
	_note()


func _take(r: String) -> void:
	taken.append(r)
	ropes += 1
	_coils[r].queue_free()
	_coils[r] = null
	stage.acoustics.play("creak", stage.observer.camera.position, -14.0, 1.4)
	stage.hud.say("Forty metres, and sound. It will reach the bottom of something.", 6.0)
	_note()


func _rig(d: CaveLayout.Pitch) -> void:
	ropes -= 1
	d.rigged = true
	stage.props.rope(d)
	stage.acoustics.play("tap", d.top, -6.0, 0.7)
	stage.acoustics.play_in(0.5, "tap", d.top, -6.0, 0.72)
	stage.acoustics.play_in(1.0, "tap", d.top, -6.0, 0.7)
	_note()


func _climb(d: CaveLayout.Pitch) -> void:
	stage.observer.take_rope(d)
	stage.hud.say("Forward to go on, back to change your mind.", 4.0)


func _note() -> void:
	changed.emit()
	save()


# --- Keeping it ----------------------------------------------------------------------------

func save() -> void:
	var rigged := []
	for d in stage.cave.layout.pitches:
		if d.rigged:
			rigged.append(d.name)
	var f := FileAccess.open(SAVE, FileAccess.WRITE)
	if f:
		f.store_string(JSON.stringify({done = done, found = found, taken = taken, ropes = ropes, rigged = rigged, room = stage._safe, seen = (stage.director as Ecology).seen_it}))


## Returns the room to wake up in.
func restore() -> String:
	var all: Variant = JSON.parse_string(FileAccess.get_file_as_string(SAVE))
	if not all is Dictionary:
		return "mouth"
	for r: Variant in all.get("done", []):
		if STATIONS.has(r) and not r in done:
			done.append(r)
	found = all.get("found", [])
	ropes = int(all.get("ropes", 0))
	for r: Variant in all.get("taken", []):
		if _coils.get(r):
			taken.append(r)
			_coils[r].queue_free()
			_coils[r] = null
	for d in stage.cave.layout.pitches:
		if d.name in all.get("rigged", []) and not d.rigged:
			d.rigged = true
			stage.props.rope(d)
	(stage.director as Ecology).seen_it = all.get("seen", false)
	changed.emit()
	return all.room if stage.cave.layout.find(all.get("room", "")) >= 0 else "mouth"


static func forget() -> void:
	if saved():
		DirAccess.remove_absolute(SAVE)


## Ways out of what is known that have not been followed.
func leads() -> int:
	var n := 0
	var l := stage.cave.layout
	for t in l.tunnels:
		n += int((l.rooms[t.a].name in done) != (l.rooms[t.b].name in done))
	return n
