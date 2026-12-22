class_name WebFit
extends Node
## Fits the lab to whatever is showing the web page: interface sized in page
## pixels, a wider view on a tall phone, and fewer rendered pixels when the
## frame rate is poor.

const GOOD_ENOUGH := 40.0

var _wait := 6.0


func _ready() -> void:
	var w := get_window()
	w.content_scale_mode = Window.CONTENT_SCALE_MODE_DISABLED
	w.size_changed.connect(_fit)
	_fit()


func _fit() -> void:
	var w := get_window()
	var density := maxf(DisplayServer.screen_get_scale(), 1.0)
	w.content_scale_factor = density
	# Nobody can see three rendered pixels per point in the dark.
	w.scaling_3d_scale = minf(w.scaling_3d_scale, 1.0 / minf(density, 1.6) if density > 1.0 else 1.0)
	_wait = maxf(_wait, 2.0)


func _process(dt: float) -> void:
	var camera := get_viewport().get_camera_3d()
	if camera:
		var s := get_viewport().get_visible_rect().size
		camera.fov = 72.0 if s.x > s.y else 95.0
	_wait -= dt
	if _wait > 0.0:
		return
	_wait = 2.0
	var w := get_window()
	if Engine.get_frames_per_second() < GOOD_ENOUGH and w.scaling_3d_scale > 0.35:
		w.scaling_3d_scale = maxf(w.scaling_3d_scale * 0.85, 0.35)
