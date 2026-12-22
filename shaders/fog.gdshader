shader_type fog;
// Fills the cave with air that is different everywhere. See haze.gdshaderinc.

#include "haze.gdshaderinc"

uniform float amount = 1.0;

void fog() {
	vec4 air = air_at(WORLD_POSITION);
	DENSITY = thickness(WORLD_POSITION, air, TIME) * amount;
	ALBEDO = air_colour(air.a);
	EMISSION = vec3(0.0010, 0.0016, 0.0020) * air_colour(air.a);
}
