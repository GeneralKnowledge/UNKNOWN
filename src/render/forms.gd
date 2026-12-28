class_name Forms
## Shapes that come out the same every time, worked out beforehand by
## tools/forms.gd. Anything not found on disk is simply made on the spot.

const DIR := "res://assets/forms/"

static var remake := false     ## ignore what is on disk
static var made := {}          ## name -> Resource or PackedByteArray, while remaking


static func mesh(name: String, make: Callable) -> ArrayMesh:
	if not remake and ResourceLoader.exists(DIR + name + ".res"):
		return load(DIR + name + ".res")
	var m: ArrayMesh = make.call()
	m.resource_name = name
	if remake:
		made[name] = m
	return m


## With its smaller copies, ready to go to the graphics card.
static func picture(name: String, make: Callable) -> ImageTexture:
	var i: Image
	if not remake and ResourceLoader.exists(DIR + name + ".res"):
		i = load(DIR + name + ".res")
	else:
		i = make.call()
		i.generate_mipmaps()
		if remake:
			made[name] = i
	return ImageTexture.create_from_image(i)


## Where things lie that are strewn about a cave, sorted into blocks: an array
## of whatever `make` returns. Worked out again if the cave has changed since.
static func places(what: String, cave: CaveField, make: Callable) -> Array:
	var name := "%s_%s_%d_%s%s" % [what, cave.layout.name, roundi(Quality.current().clutter * 100.0), "lite_" if Quality.lite() else "", (cave.baked.key if cave.baked else cave.layout.key()).md5_text().left(8)]
	return bytes_to_var(numbers(name, func() -> PackedByteArray: return var_to_bytes(make.call())))


static func numbers(name: String, make: Callable) -> PackedByteArray:
	if not remake and FileAccess.file_exists(DIR + name + ".bin"):
		return FileAccess.get_file_as_bytes(DIR + name + ".bin").decompress_dynamic(-1, FileAccess.COMPRESSION_GZIP)
	var b: PackedByteArray = make.call()
	if remake:
		made[name] = b
	return b
