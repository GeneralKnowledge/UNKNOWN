class_name SurveyBook
extends Control
## The page the player is filling in: a sketch of the cave from the side and
## above at once, the way survey books cheat, and the last thing written.

const INK := Color(0.12, 0.09, 0.07)
const RED := Color(0.45, 0.10, 0.06)
var trip: Expedition


func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	visible = false


func open(p_trip: Expedition) -> void:
	trip = p_trip
	visible = true
	queue_redraw()


func _flat(p: Vector3) -> Vector2:
	return Vector2(p.x, -p.y * 1.5 + p.z * 0.62)


func _draw() -> void:
	if trip == null:
		return
	var l := trip.stage.cave.layout
	var sheet := Rect2(Vector2.ZERO, size).grow(-minf(size.x, size.y) * 0.05)
	if Quality.touch():
		sheet.size.y -= 48.0  # the buttons sit there
	draw_rect(sheet, Color(0.56, 0.52, 0.41))
	for k in int(sheet.size.y / 22.0):
		draw_line(sheet.position + Vector2(0, k * 22.0), sheet.position + Vector2(sheet.size.x, k * 22.0), Color(0.35, 0.40, 0.42, 0.18), 1.0)
	var font := get_theme_default_font()
	var small := clampi(int(size.y / 40.0), 10, 17)
	var here := trip.stage._room
	# What is worth showing: what has been surveyed, and one passage beyond.
	var seen := Rect2(_flat(l.at("mouth")), Vector2.ZERO).grow(16.0)
	for r: String in trip.done + ([here] if l.find(here) >= 0 else []):
		seen = seen.expand(_flat(l.at(r)))
	seen = seen.grow(14.0)
	var inner := sheet.grow_individual(-24, -52, -24, -64)
	var scale_by := minf(inner.size.x / seen.size.x, inner.size.y / seen.size.y)
	var place := func(p: Vector3) -> Vector2:
		return inner.get_center() + (_flat(p) - seen.get_center()) * scale_by
	for t in l.tunnels:
		var a := l.rooms[t.a]
		var b := l.rooms[t.b]
		var ka: bool = a.name in trip.done
		var kb: bool = b.name in trip.done
		if ka and kb:
			var p: Vector2 = place.call(a.stand)
			var q: Vector2 = place.call(b.stand)
			var off := (q - p).orthogonal().normalized() * clampf(t.radius * scale_by * 0.5, 1.5, 8.0)
			draw_line(p + off, q + off, INK, 1.5, true)
			draw_line(p - off, q - off, INK, 1.5, true)
		elif ka or kb:
			var from := a.stand if ka else b.stand
			var to := b.stand if ka else a.stand
			var p: Vector2 = place.call(from)
			var q: Vector2 = place.call(from.lerp(to, 0.45))
			draw_dashed_line(p, q, RED, 1.5, 6.0, true, true)
			draw_string(font, q + Vector2(-3, 5), "?", HORIZONTAL_ALIGNMENT_LEFT, -1, small + 3, RED)
	for i in trip.done.size():
		var r := l.rooms[l.find(trip.done[i])]
		var c: Vector2 = place.call(r.stand)
		var w := clampf(r.radius * scale_by * 0.8, 6.0, 44.0)
		var ring := PackedVector2Array()
		for k in 25:
			var a := TAU * k / 24.0
			ring.append(c + Vector2(cos(a) * w, sin(a) * w * 0.62 * r.flat) * (1.0 + 0.10 * sin(k * 2.7 + i) + 0.06 * sin(k * 5.0)) if k < 24 else ring[0])
		draw_colored_polygon(ring.slice(0, 24), Color(0.50, 0.46, 0.36))
		draw_polyline(ring, INK, 1.6, true)
		if l.water_at(r.stand + Vector3.DOWN * 1.5) > r.stand.y - 1.6:
			for k in 3:
				draw_line(c + Vector2(-w * 0.5, k * 4.0), c + Vector2(w * 0.5, k * 4.0), Color(0.15, 0.25, 0.32), 1.0)
		draw_string(font, c + Vector2(-60, -w * 0.62 * r.flat - 5), Expedition.STATIONS[r.name][0], HORIZONTAL_ALIGNMENT_CENTER, 120, small, INK)
	if l.find(here) >= 0:
		var c: Vector2 = place.call(trip.stage.observer.camera.global_position)
		draw_line(c - Vector2(5, 5), c + Vector2(5, 5), RED, 2.5, true)
		draw_line(c - Vector2(5, -5), c + Vector2(5, -5), RED, 2.5, true)
	var top := sheet.position + Vector2(20, 26)
	draw_string(font, top, "%d of %d stations     %d finds     %d ways not followed%s" % [trip.done.size(), Expedition.STATIONS.size(),
			trip.found.size(), trip.leads(), "     carrying a rope" if trip.ropes > 0 else ""], HORIZONTAL_ALIGNMENT_LEFT, -1, small + 1, INK)
	var last := "Take a station at each striped pole." if trip.done.is_empty() else "%s: %s" % [Expedition.STATIONS[trip.done[-1]][0], Expedition.STATIONS[trip.done[-1]][1]]
	draw_multiline_string(font, Vector2(sheet.position.x + 20, sheet.end.y - 34), last, HORIZONTAL_ALIGNMENT_LEFT, sheet.size.x - 40, small + 1, 2, INK)
