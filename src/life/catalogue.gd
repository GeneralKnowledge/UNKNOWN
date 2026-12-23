class_name Catalogue
## Everyone who has been written down, kept between sessions. The laboratory
## and the cave read and write the same one.

const PATH := "user://catalogue.json"

static var all := {}              ## id -> Organism, in the order they were added
static var path := PATH           ## tests use another
static var _loaded := false


static func open() -> void:
	if _loaded:
		return
	_loaded = true
	all.clear()
	for p: String in [path, path + ".old"]:
		if not FileAccess.file_exists(p):
			continue
		var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(p))
		if d is Dictionary and d.get("organisms") is Array:
			for e: Variant in d.organisms:
				var o := Organism.from_data(e)
				if o:
					all[o.id] = o
			return


static func reopen() -> void:
	_loaded = false
	open()


static func save() -> void:
	var out := []
	for o: Organism in all.values():
		out.append(o.to_data())
	# The last good copy stays until the new one is complete.
	var f := FileAccess.open(path + ".new", FileAccess.WRITE)
	if f == null:
		push_warning("The catalogue could not be saved: %s" % error_string(FileAccess.get_open_error()))
		return
	f.store_string(JSON.stringify({"format": Organism.FORMAT, "organisms": out}))
	f.close()
	if FileAccess.file_exists(path):
		DirAccess.rename_absolute(path, path + ".old")
	DirAccess.rename_absolute(path + ".new", path)


static func find(id: String) -> Organism:
	open()
	return all.get(id)


## Keep somebody, and what is known of the line that led to them. `known` holds
## records that are not in the catalogue yet, by id.
static func keep(o: Organism, known := {}) -> void:
	open()
	o.kept = true
	all[o.id] = o
	var up: Array = [o]
	while not up.is_empty():
		for p: String in (up.pop_back() as Organism).parents:
			if not all.has(p) and known.has(p):
				all[p] = known[p]
				up.append(known[p])
	save()


static func listed() -> Array:
	open()
	return all.values().filter(func(o: Organism) -> bool: return o.kept)


static func forget(id: String) -> void:
	open()
	var o: Organism = all.get(id)
	if o and not children(id).is_empty():
		# Others are descended from it. It leaves the list, not the family.
		o.kept = false
		o.resident = false
	else:
		all.erase(id)
	save()


static func copy(o: Organism) -> Organism:
	var c := Organism.from_data(o.to_data().duplicate(true))
	c.id = Organism.new_id()
	c.name = o.name + " (copy)"
	c.origin = "copied"
	c.resident = false
	c.sightings = []
	c.parents = PackedStringArray([o.id])
	c.history = [{"what": "Copied from %s" % o.name, "changes": []}]
	keep(c)
	return c


static func children(id: String) -> Array:
	open()
	return all.values().filter(func(o: Organism) -> bool: return id in o.parents)


## The oldest ancestor still on record.
static func root_of(o: Organism) -> Organism:
	open()
	var seen := {}
	while not o.parents.is_empty() and all.has(o.parents[0]) and not seen.has(o.id):
		seen[o.id] = true
		o = all[o.parents[0]]
	return o


# --- The cave --------------------------------------------------------------------------------------

static func residents() -> Array:
	open()
	return all.values().filter(func(o: Organism) -> bool: return o.resident)


## Somebody saw this creature. The first time, it is written down; after that
## it is the same one, seen again.
static func witness(cfg: CreatureConfig, where: String) -> Organism:
	open()
	var o: Organism = all.get(cfg.organism_id)
	if o == null:
		o = Organism.of(cfg, "met")
		if cfg.organism_id == "":
			cfg.organism_id = o.id
		o.kept = true
		all[o.id] = o
	o.place = where
	o.sightings.append({"when": int(Time.get_unix_time_from_system()), "where": where})
	if o.sightings.size() > 40:
		o.sightings.pop_front()
	save()
	return o
