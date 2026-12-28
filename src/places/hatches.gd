class_name Hatches
extends Node3D
## There are small doors in the walls, with numbers. Behind them is what keeps the
## pipes in order. It comes out when something wants stitching, stitches it, goes
## in again, and shuts the door.

const OUT := 7.0               ## seconds it is about, more or less

class One:
	var at: Vector3
	var n: Vector3             ## away from the wall
	var flap: Node3D
	var t := -1.0
	var wait := 0.0
	var seed := 0.0
	var tapped := 0

var stage: Descent
var _all: Array[One] = []
var _view := PartRenderer.new()


func setup(p_stage: Descent) -> void:
	stage = p_stage
	var w := Works.open(stage, self)
	var vein := w.paint(Color(0.24, 0.06, 0.07), 0.0, 0.1)
	var k := 0
	for q: Array in [[Vector3(-55, 2.3, 6.5), Vector3.LEFT], [Vector3(-55, 2.3, 17.0), Vector3.LEFT], [Vector3(-52, 2.2, 19.0), Vector3.RIGHT], [Vector3(-29, 4.6, 56.0), Vector3.BACK],
			[Vector3(40.5, 2.2, 103.0), Vector3.BACK], [Vector3(36, 2.3, 92.0), Vector3.FORWARD], [Vector3(-8.2, 2.6, 119.0), Vector3.FORWARD], [Vector3(-7.5, 2.3, 126.0), Vector3.BACK], [Vector3(36.5, 1.5, -12), Vector3.BACK], [Vector3(-46.9, 2.4, 33.6), Vector3.RIGHT]]:
		var o := One.new()
		o.n = -(q[1] as Vector3)
		o.at = (q[0] as Vector3) + q[1] * (stage.cave.trace(q[0], q[1], 12.0) - 0.02)
		o.seed = k * 3.7
		o.wait = 1.0 + fposmod(k * 1.7, 4.0)
		k += 1
		var turn := atan2(o.n.x, o.n.z)
		w.next()
		w.box(w.bench, Vector3(0.46, 0.40, 0.05), w.steel, o.at).rotation.y = turn
		w.box(w.bench, Vector3(0.36, 0.30, 0.06), w.black, o.at).rotation.y = turn
		w.plate("M%d" % (100 + k), o.at + Vector3(0, 0.27, 0) + o.n * 0.02, turn, 0.06, Works.PLATE, Works.INK)
		# What it is about: something that runs up the wall from the hatch, and has been mended.
		var side := Vector3.UP.cross(o.n)
		var x := o.at + side * 0.10 + Vector3.UP * 0.34 + o.n * 0.05
		w.pipe([x, x + Vector3.UP * 1.9], 0.045, vein)
		for i in 9:
			w.box(w.bench, Vector3(0.13, 0.010, 0.014), w.black, x + Vector3(0, 0.62 + i * 0.045, 0) + o.n * 0.047).rotation.y = turn
		o.flap = Node3D.new()
		o.flap.transform = Transform3D(Basis(Vector3.UP, turn), o.at + Vector3(0, 0.15, 0) + o.n * 0.04)
		add_child(o.flap)
		var lid := MeshInstance3D.new()
		lid.mesh = Flock.boxes([[Vector3(0, -0.15, 0), Vector3(0.36, 0.30, 0.015)], [Vector3(0, -0.26, 0.015), Vector3(0.10, 0.02, 0.02)]])
		lid.material_override = w.steel
		o.flap.add_child(lid)
		stage.sight.watch(o.flap, AABB(o.at - Vector3.ONE, Vector3.ONE * 2.0))
		_all.append(o)
	w.combine()
	add_child(_view)
	_view.setup(MeshForge.hand(), "hand", _all.size(), 5)
	if Quality.lite():
		_view.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


func tick(dt: float) -> void:
	var eye := stage.observer.camera.global_position
	var shown := 0
	for o in _all:
		if eye.distance_to(o.at) > 16.0:
			o.t = -1.0
			o.flap.rotation.x = 0.0
			continue
		if o.t < 0.0:
			o.wait -= dt
			if o.wait <= 0.0:
				o.t = 0.0
				o.tapped = 0
				o.wait = randf_range(5.0, 12.0)
				stage.acoustics.play("creak", o.at, -26.0, 2.2)
			continue
		var was := o.t
		o.t += dt
		# Out, up to where it leaks, four stitches, and home.
		var lift := smoothstep(0.0, 0.7, o.t) * smoothstep(OUT + 0.3, OUT - 0.4, o.t)
		o.flap.rotation.x = -1.35 * lift
		var up := smoothstep(0.6, 2.2, o.t) * smoothstep(OUT - 0.5, OUT - 2.0, o.t)
		var working := o.t > 2.3 and o.t < OUT - 2.1
		var side := Vector3.UP.cross(o.n)
		var dir := Vector3.UP if o.t < OUT * 0.6 else Vector3.DOWN
		var p := o.at + Vector3.UP * (up * 0.98 + (0.03 * sin(o.t * 7.0) if working else 0.0)) + side * 0.10 * smoothstep(0.0, 0.3, up)
		p += o.n * (0.09 - 0.20 * smoothstep(0.12, 0.0, up))
		var phase := up * 34.0 + 0.0001
		if up > 0.01:
			var b := Basis(dir.cross(o.n), dir, o.n) * Basis(Vector3.RIGHT, 0.42)
			var size := 0.15
			_view.put(shown, b * Basis.from_scale(Vector3(1.0 if fmod(o.seed, 2.0) < 1.0 else -1.0, 1, 1) * size), p + o.n * size * 0.3 - dir * size * 0.4, 0.52 + (0.20 * sin(o.t * 7.0) if working else 0.0), 0.9, o.seed, phase if not working else 0.0)
			shown += 1
		if working and int(o.t * 7.0 / TAU) != int(was * 7.0 / TAU):
			stage.acoustics.play("tap", p, -30.0, 2.4)
		if o.t > OUT + 0.4:
			o.t = -1.0
			o.flap.rotation.x = 0.0
			stage.acoustics.play("tap", o.at, -20.0, 0.9)
	_view.upload(stage.cave.layout.bounds, shown)
