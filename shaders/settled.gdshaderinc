// Wet things glitter when a bump is smaller than a pixel: the highlight lands on
// one pixel, misses the next, and crawls as the torch moves. Where the surface
// turns a lot within a pixel it is made that much rougher, so the same light is
// spread over all of it. For use in fragment shaders.
float settled(float rough, vec3 n) {
	vec3 across = dFdx(n);
	vec3 down = dFdy(n);
	float turn = min((dot(across, across) + dot(down, down)) * 0.8, 0.40);
	return pow(rough * rough * rough * rough + turn, 0.25);
}

// A bump can lean further over than the surface it is on, and then it faces away
// from an eye that can plainly see it. By a torch held next to the eye that is a
// hard black hole in the rock. This leans such a normal back, gently, and leaves
// the ones that face the eye as they are.
vec3 facing(vec3 n, vec3 view) {
	float f = dot(n, view);
	return normalize(n + view * 0.5 * (sqrt(f * f + 0.09) - f));
}
