class_name CaveBake
extends Resource
## A cave worked out beforehand: its field, its meshes and its air. Carving is
## slow in a browser. tools/bake.gd writes these; a cave whose layout has changed
## since is carved again when it is loaded, so a stale one is slow, never wrong.

@export var key := ""
@export var size := Vector3i.ZERO
@export var field: PackedByteArray      ## half floats, compressed
@export var meshes: Array[ArrayMesh] = []
@export var sight: PackedByteArray      ## see Sightlines, compressed
@export var air_size := Vector3i.ZERO
@export var air: PackedByteArray        ## see Atmosphere.chart, compressed


static func path(cave: String) -> String:
	return "res://assets/caves/%s.res" % cave


static func find(layout: CaveLayout) -> CaveBake:
	if not ResourceLoader.exists(path(layout.name)):
		return null
	var b: CaveBake = load(path(layout.name))
	return b if b.key == layout.key() else null


func pack(data: PackedFloat32Array, n: Vector3i) -> void:
	size = n
	var fine := data.duplicate()
	for i in fine.size():
		fine[i] = snappedf(fine[i], 1.0 / 256.0)
	var img := Image.create_from_data(n.x * n.y, n.z, false, Image.FORMAT_RF, fine.to_byte_array())
	img.convert(Image.FORMAT_RH)
	field = img.get_data().compress(FileAccess.COMPRESSION_ZSTD)


func unpack() -> PackedFloat32Array:
	var raw := field.decompress(size.x * size.y * size.z * 2, FileAccess.COMPRESSION_ZSTD)
	var img := Image.create_from_data(size.x * size.y, size.z, false, Image.FORMAT_RH, raw)
	img.convert(Image.FORMAT_RF)
	return img.get_data().to_float32_array()
