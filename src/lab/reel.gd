class_name Reel
extends RefCounted
## The last few seconds of a body, as it was drawn, so that it can be stopped
## and taken back a frame at a time. It keeps pictures of poses, not the state
## of the animal: going back is for looking, and life goes on from the end.

const LENGTH := 360

var frames: Array = []
var at := -1                  ## -1 = the present


func clear() -> void:
	frames.clear()
	at = -1


static func _skins(c: Creature) -> Array:
	return c.find_children("*", "GeometryInstance3D", true, false).filter(func(n: Node) -> bool: return n.has_method("held"))


func record(bodies: Array) -> void:
	var f := []
	for c: Creature in bodies:
		var poses := []
		for n: Node in _skins(c):
			poses.append([n, n.held()])
		f.append([c, poses, Bones.read(c)])
	frames.append(f)
	if frames.size() > LENGTH:
		frames.pop_front()


## Go to a frame. Returns what Bones.read gave at the time, one per body.
func show(i: int) -> Array:
	at = clampi(i, 0, frames.size() - 1)
	var out := []
	for b: Array in frames[at]:
		if not is_instance_valid(b[0]):
			continue
		for p: Array in b[1]:
			p[0].show_held(p[1])
		out.append(b[2])
	return out


func bytes() -> int:
	if frames.is_empty():
		return 0
	return var_to_bytes(frames.back().map(func(b: Array) -> Array: return b[1].map(func(p: Array) -> Variant: return p[1]))).size() * frames.size()
