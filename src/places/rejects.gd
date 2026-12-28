class_name Rejects
extends Node3D
## They did not pass. Nothing is done about it: that would need somebody to sign
## for it, and nobody has. So they are stood in rows, and dusted.

const LOW := Vector3(29.6, -0.3, -27.4)
const HIGH := Vector3(50.4, 6.0, -9.6)
const LANE := 2.9              ## metres either side of the way through, for whatever needs it

var stage: Descent
var _dust := 0.0


func setup(p_stage: Descent) -> void:
	stage = p_stage
	var l := stage.cave.layout
	var r := RandomNumberGenerator.new()
	r.seed = 9
	var poses := ["standing", "standing", "standing", "reject_a", "reject_b", "reject_c", "reject_d"]
	var who := {}
	var tags: Array[Transform3D] = []
	var w := Works.open(stage, self)
	var nest := l.find("nest")
	var number := 0
	var near: Array = []
	for i in 14:
		for k in 11:
			var p := Vector3(LOW.x + 0.9 + i * 1.46, LOW.y, LOW.z + 0.9 + k * 1.62)
			var clear := true
			for id: int in l.links[nest]:
				var t: CaveLayout.Tunnel = l.tunnels[id]
				var q := Geometry3D.get_closest_point_to_segment(Vector3(p.x, 0, p.z), Vector3(t.from.x, 0, t.from.z), Vector3(t.to.x, 0, t.to.z))
				clear = clear and Vector2(p.x - q.x, p.z - q.z).length() > LANE
			if not clear or stage.cave.dist(p + Vector3.UP) < 0.5:
				continue
			number += 1
			p.y = w.floor_at(p + Vector3.UP)
			var pose: String = poses[r.randi() % poses.size()]
			if not who.has(pose):
				who[pose] = [] as Array[Transform3D]
			who[pose].append(Transform3D(Basis(Vector3.UP, -PI / 2 + r.randfn() * 0.02), p))
			tags.append(Transform3D(Basis(Vector3.UP, -PI / 2), p + Vector3(-0.145, 1.17, 0)))
			near.append([p, number])
	var skin := Flock.body("alike")
	skin.set_shader_parameter("clothed", 1.0)
	skin.set_shader_parameter("cloth", Color(0.30, 0.17, 0.06))
	skin.set_shader_parameter("gore", 0.0)
	for pose: String in who:
		Flock.of(stage, self, BodyForge.who(pose), skin, who[pose], 5.0, 42.0, 0.06, 6.0)
	Flock.of(stage, self, Flock.boxes([[Vector3.ZERO, Vector3(0.10, 0.065, 0.004)], [Vector3(0, 0.10, -0.01), Vector3(0.006, 0.16, 0.003)]]), w.white, tags, 99.0, 26.0, 0.0)
	# One in five can be read from the way through.
	for q: Array in near:
		if int(q[1]) % 3 == 0:
			var t := w.letter("%d\n%s" % [q[1], ["LEFT", "HAIR", "TOO MANY", "COLD", "ASKED", "AS ABOVE", "VOICE", "BLINKS"][int(q[1]) / 3 % 8]], (q[0] as Vector3) + Vector3(-0.152, 1.17, 0), -PI / 2, 0.022)
			t.line_spacing = 2.0
			t.visibility_range_end = 5.0
	for x: float in [34.0, 40.0, 46.0]:
		w.strip(Vector3(x, 5.9, -18.5), 0.0, Color(0.88, 0.94, 0.96), 4.2, 13.0)
	w.next()
	w.plate("DID NOT PASS", Vector3(40, 5.0, LOW.z - 0.45), 0.0, 0.30)
	w.plate("AWAITING AUTHORISATION\nTO DISPOSE", Vector3(50.86, 4.2, -18.0), -PI / 2, 0.20)
	w.board("STANDING", number, Vector3(46.0, 3.2, -9.13), PI, "to be decided")
	w.close(AABB(LOW - Vector3.ONE, HIGH - LOW + Vector3.ONE * 2.0))
