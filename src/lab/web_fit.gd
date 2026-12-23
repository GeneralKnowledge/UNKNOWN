class_name WebFit
extends Node
## Fits the lab to whatever is showing the web page: interface sized in page
## pixels, a wider view on a tall phone, and fewer rendered pixels when the
## frame rate is poor.

const GOOD_ENOUGH := 40.0
const WORTH_IT := 1.08    # frames gained by a coarser picture, or it goes back

var _wait := 6.0
var _floor := 0.5
var _before := 0.0        # frame rate and resolution before the last step down
var _sharper := 1.0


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
	# Never coarser than about one rendered pixel per point.
	_floor = clampf(1.15 / density, 0.4, 0.7)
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
	var fps := Engine.get_frames_per_second()
	if _before > 0.0 and fps < _before * WORTH_IT:
		# Something else is the limit: a phone saving its battery holds every page
		# to 30 frames, and no amount of blur will change that.
		w.scaling_3d_scale = _sharper
		_before = 0.0
		_wait = 30.0
		return
	_before = 0.0
	if fps < GOOD_ENOUGH and w.scaling_3d_scale > _floor:
		_before = fps
		_sharper = w.scaling_3d_scale
		w.scaling_3d_scale = maxf(w.scaling_3d_scale * 0.8, _floor)
