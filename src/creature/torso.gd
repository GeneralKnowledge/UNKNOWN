class_name Torso
extends RefCounted
## Somebody's trunk, as a part. Has places for two arms, two legs and a head.

const SHOULDER := Vector3(0.185, 0.205, -0.01)
const HIP := Vector3(0.095, -0.285, 0.0)
const NECK := Vector3(0.0, 0.40, 0.015)

var host := 0                  ## skin point it grows from, where that applies
var at := Transform3D.IDENTITY ## in the frame of the body
var roll := 0.0
var sink := 0.0                ## how much of it is still inside, metres
var size := 1.0
var seed := 0.0


## Where the k-th limb is attached: shoulders and hips by turns, so that even
## an incomplete set crawls.
static func socket(k: int) -> Vector3:
	match k % 4:
		0: return SHOULDER
		1: return Vector3(-HIP.x, HIP.y, HIP.z)
		2: return Vector3(-SHOULDER.x, SHOULDER.y, SHOULDER.z)
	return HIP
