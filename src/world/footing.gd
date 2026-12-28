class_name Footing
extends Resource
## What stands about that a person cannot walk through, and exactly where its edge
## is: the ground in ten-centimetre squares, and how high each is taken up. Cut from
## the things themselves by tools/touch.gd and tools/touch.py, so that a hitbox is
## never a different shape from what is seen.

const CELL := 0.1
const NEAR := 0.24                  ## how close your middle comes to an edge

@export var cells: PackedInt32Array ## x, z, from, to, four at a time; heights in centimetres

var _by := {}


static func find(cave: String) -> Footing:
	var path := "res://assets/caves/%s_footing.res" % cave
	if not ResourceLoader.exists(path):
		return null
	var f: Footing = load(path)
	f._sort()
	return f


func _sort() -> void:
	if not _by.is_empty():
		return
	for i in range(0, cells.size(), 4):
		_by[Vector2i(cells[i], cells[i + 1])] = Vector2(cells[i + 2], cells[i + 3]) * 0.01


## Is there anything there, at the height of somebody standing at p?
func taken(p: Vector3) -> bool:
	var h: Variant = _by.get(Vector2i(int(floorf(p.x / CELL)), int(floorf(p.z / CELL))))
	return h != null and h.y > p.y + 0.35 and h.x < p.y + 1.55


## Where somebody's feet end up who tried to put them at p.
func keep_off(p: Vector3) -> Vector3:
	for _again in 3:
		var deepest := 0.0
		var push := Vector2.ZERO
		var on := Vector2(p.x, p.z)
		var mid := Vector2i(int(floorf(p.x / CELL)), int(floorf(p.z / CELL)))
		for x in range(-3, 4):
			for z in range(-3, 4):
				var c := mid + Vector2i(x, z)
				var h: Variant = _by.get(c)
				if h == null or h.y < p.y + 0.35 or h.x > p.y + 1.55:
					continue
				var low := Vector2(c) * CELL
				var off := on - on.clamp(low, low + Vector2.ONE * CELL)
				var far := off.length()
				if far < 0.001:
					off = on - low - Vector2.ONE * CELL * 0.5
					far = 0.0
				if NEAR - far > deepest:
					deepest = NEAR - far
					push = off.normalized() * deepest
		if deepest <= 0.001:
			break
		p.x += push.x
		p.z += push.y
	return p
