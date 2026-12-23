class_name Forms
## Shapes that come out the same every time, worked out beforehand by
## tools/forms.gd. Anything not found on disk is simply made on the spot.

const DIR := "res://assets/forms/"

static var remake := false     ## ignore what is on disk
static var made := {}          ## name -> ArrayMesh or PackedByteArray, while remaking


static func mesh(name: String, make: Callable) -> ArrayMesh:
	if not remake and ResourceLoader.exists(DIR + name + ".res"):
		return load(DIR + name + ".res")
	var m: ArrayMesh = make.call()
	m.resource_name = name
	if remake:
		made[name] = m
	return m


static func numbers(name: String, make: Callable) -> PackedByteArray:
	if not remake and FileAccess.file_exists(DIR + name + ".bin"):
		return FileAccess.get_file_as_bytes(DIR + name + ".bin").decompress_dynamic(-1, FileAccess.COMPRESSION_GZIP)
	var b: PackedByteArray = make.call()
	if remake:
		made[name] = b
	return b
