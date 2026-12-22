class_name GaitClock
extends RefCounted
## Decides which limbs may lift. Limbs decide for themselves whether they want to.

var clock := 0.0
var groups := 2
var window := 0.5


func setup(kind: int, limbs: int) -> void:
	match kind:
		CreatureConfig.Gait.ALTERNATING:
			groups = 2
			window = 0.5
		CreatureConfig.Gait.RIPPLE:
			groups = 4
			window = 0.42
		CreatureConfig.Gait.WAVE:
			groups = clampi(limbs / 2, 3, 9)
			window = 0.36
		_:
			groups = 1
			window = 2.0


func tick(dt: float, speed: float, stride: float) -> void:
	clock = fposmod(clock + dt * clampf(speed / maxf(stride * 2.0, 0.1), 0.5, 4.0), 1.0)


func open(group: int) -> bool:
	return fposmod(clock + float(group % groups) / groups, 1.0) < window
