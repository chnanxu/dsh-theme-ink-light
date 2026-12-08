struct Params {
	viewport: vec4f,
	// x = focus, y = dark, z = season, w = allow motion
	state: vec4f,
	tint: vec4f,
	// x = CSS corner radius, y = protected text inset, zw = reflected light position
	shape: vec4f,
};

@group(0) @binding(0) var<uniform> params: Params;

const PI: f32 = 3.1415927;
const TAU: f32 = 6.2831853;

struct Acc { c: vec3f, a: f32 };

fn hash(p: vec2f) -> f32 {
	var q = fract(p * vec2f(0.1031, 0.1030));
	q = q + dot(q, q.yx + 33.33);
	return fract((q.x + q.y) * q.x);
}

fn noise(p: vec2f) -> f32 {
	let i = floor(p);
	let f = fract(p);
	let u = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2f(1.0, 0.0)), u.x),
		mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0)), u.x), u.y);
}

fn over(acc: Acc, color: vec3f, opacity: f32) -> Acc {
	let a = clamp(opacity, 0.0, 1.0);
	return Acc(color * a + acc.c * (1.0 - a), a + acc.a * (1.0 - a));
}

fn segment(p: vec2f, a: vec2f, b: vec2f) -> f32 {
	let v = b - a;
	return length(p - a - v * clamp(dot(p - a, v) / max(dot(v, v), 0.001), 0.0, 1.0));
}

fn rounded_rect(p: vec2f, size: vec2f, r: f32) -> f32 {
	let q = abs(p - size * 0.5) - size * 0.5 + r;
	return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

fn spring_glass(px: vec2f, size: vec2f, t: f32, dark: bool, rim: f32) -> Acc {
	var acc = Acc(vec3f(0.0), 0.0);
	let silver = select(vec3f(0.70, 0.81, 0.76), vec3f(0.66, 0.84, 0.74), dark);
	let top = exp(-px.y / 5.0) * (0.54 + 0.46 * noise(vec2f(px.x * 0.013, 6.7)));
	acc = over(acc, silver, top * select(0.14, 0.16, dark));
	acc = over(acc, silver, rim * (0.15 + params.state.x * 0.08));
	let aa = 0.55 / max(params.viewport.z, 1.0);
	for (var i = 0; i < 22; i = i + 1) {
		let fi = f32(i);
		let h = vec2f(hash(vec2f(fi, 17.3)), hash(vec2f(fi, 39.7)));
		let r = 0.85 + h.y * h.y * 2.7;
		let side = i % 4;
		var center = vec2f(24.0 + h.x * (size.x - 48.0), 4.0 + h.y * 6.0);
		if (side == 1) { center.y = size.y - 4.0 - h.y * 5.0; }
		if (side >= 2) {
			let travel = select(0.0, t * 0.62, i % 5 == 0);
			center = vec2f(select(5.0 + h.y * 4.0, size.x - 5.0 - h.y * 4.0, side == 3),
				fract(h.x + travel / (size.y + 30.0)) * (size.y + 30.0) - 15.0);
		}
		let p = (px - center) / vec2f(0.84, 1.12);
		let d = length(p);
		if (d > r + 2.0) { continue; }
		let cover = 1.0 - smoothstep(r - aa, r + aa, d);
		let contact = exp(-pow((d - r * 0.82) / (aa + 0.17), 2.0));
		let highlight = exp(-dot(p + vec2f(r * 0.30, r * 0.42), p + vec2f(r * 0.30, r * 0.42)) / max(r * r * 0.10, 0.08));
		acc = over(acc, vec3f(0.18, 0.32, 0.25), contact * select(0.22, 0.13, dark));
		acc = over(acc, silver, cover * 0.045);
		acc = over(acc, vec3f(0.92, 0.97, 0.94), highlight * cover * select(0.58, 0.67, dark));
	}
	return acc;
}

fn summer_moon(px: vec2f, size: vec2f, t: f32, dark: bool, rim: f32) -> Acc {
	var acc = Acc(vec3f(0.0), 0.0);
	let blue = select(vec3f(0.49, 0.66, 0.77), vec3f(0.64, 0.79, 0.91), dark);
	let moon = exp(-pow((px.x - size.x * 0.29) / (size.x * 0.28), 2.0)) * exp(-px.y / 5.5);
	acc = over(acc, blue, moon * select(0.16, 0.25, dark));
	acc = over(acc, blue, rim * (0.10 + params.state.x * 0.13));
	for (var i = 0; i < 5; i = i + 1) {
		let fi = f32(i);
		let h = hash(vec2f(fi, 71.3));
		let star = vec2f(24.0 + h * (size.x - 48.0), 3.8 + hash(vec2f(fi, 9.1)) * 3.0);
		let p = px - star;
		let d2 = dot(p, p);
		let twinkle = 0.9 + sin(t * 0.19 + fi * 2.3) * 0.1;
		acc = over(acc, blue, exp(-d2 / 0.40) * twinkle * select(0.20, 0.48, dark));
	}
	for (var i = 0; i < 4; i = i + 1) {
		let fi = f32(i);
		let h = hash(vec2f(fi, 41.7));
		let phase = fract(t / (5.3 + h * 3.6) + h * 4.1);
		let pulse = smoothstep(0.0, 0.12, phase) * (1.0 - smoothstep(0.22, 0.43, phase));
		let center = vec2f(size.x * (0.12 + fi * 0.23) + sin(t * 0.17 + fi * 3.0) * 8.0,
			size.y - 4.0 - h * 2.4);
		let p = px - center;
		let reflection = exp(-dot(p / vec2f(11.0, 2.2), p / vec2f(11.0, 2.2))) * pulse;
		let core = exp(-dot(p / vec2f(1.4, 0.65), p / vec2f(1.4, 0.65))) * pulse;
		acc = over(acc, vec3f(0.74, 0.80, 0.34), reflection * select(0.13, 0.29, dark));
		acc = over(acc, vec3f(0.98, 0.91, 0.53), core * select(0.42, 0.72, dark));
	}
	return acc;
}

fn autumn_paper(px: vec2f, size: vec2f, dark: bool, rim: f32) -> Acc {
	var acc = Acc(vec3f(0.0), 0.0);
	let pulp = noise(px * vec2f(0.31, 1.9));
	let fibers = pow(noise(px * vec2f(0.025, 2.4)), 5.0);
	let warm = select(vec3f(0.54, 0.37, 0.18), vec3f(0.78, 0.61, 0.37), dark);
	acc = over(acc, warm, pulp * select(0.045, 0.06, dark) + fibers * 0.10);
	let sidelight = exp(-px.y / 4.4) * exp(-px.x / (size.x * 0.62));
	acc = over(acc, vec3f(0.95, 0.82, 0.58), sidelight * select(0.20, 0.17, dark));
	acc = over(acc, warm, rim * (0.12 + params.state.x * 0.09));
	let root = vec2f(size.x - 23.0, size.y - 4.5);
	let q = root - px;
	if (q.x > -8.0 && q.x < 43.0 && q.y > -2.0 && q.y < 15.0) {
		var veins = 0.0;
		var light = 0.0;
		let aa = 0.50 / max(params.viewport.z, 1.0);
		for (var i = 0; i < 9; i = i + 1) {
			let angle = 0.08 + f32(i) * 0.16;
			let end = vec2f(cos(angle) * 36.0, sin(angle) * 12.0);
			let mid = end * 0.64;
			let d = min(segment(q, vec2f(0.0), end), segment(q, mid, end + vec2f(-2.3, 1.6)));
			veins = max(veins, 1.0 - smoothstep(0.10, 0.10 + aa, d));
			light = max(light, 1.0 - smoothstep(0.05, 0.05 + aa, segment(q + vec2f(0.0, 0.7), vec2f(0.0), end)));
		}
		let arc = (1.0 - smoothstep(0.15, 0.15 + aa, abs(length(q / vec2f(3.0, 1.0)) - 12.0)))
			* smoothstep(0.0, 2.0, min(q.x, q.y));
		acc = over(acc, warm, max(veins, arc) * select(0.26, 0.34, dark));
		acc = over(acc, vec3f(0.98, 0.86, 0.64), light * select(0.16, 0.13, dark));
	}
	return acc;
}

fn ice_frond(q: vec2f, len: f32, seed: f32) -> vec2f {
	if (q.x < -2.0 || q.x > len + 2.0 || abs(q.y) > len * 0.38 + 3.0) { return vec2f(0.0); }
	let aa = 0.58 / max(params.viewport.z, 1.0);
	let u = clamp(q.x / len, 0.0, 1.0);
	let trunkY = (sin(u * 2.6 + seed) - sin(seed)) * len * 0.035;
	let trunkWidth = mix(0.30, 0.035, u);
	let endMask = smoothstep(-aa, aa, q.x) * (1.0 - smoothstep(len - aa, len + aa, q.x));
	var body = (1.0 - smoothstep(trunkWidth, trunkWidth + aa, abs(q.y - trunkY))) * endMask;
	var crystal = body * 0.60;
	for (var j = 0; j < 8; j = j + 1) {
		let fj = f32(j);
		let at = 0.12 + fj * 0.102 + (hash(vec2f(fj + seed * 5.3, seed)) - 0.5) * 0.035;
		let root = vec2f(at * len, (sin(at * 2.6 + seed) - sin(seed)) * len * 0.035);
		let side = select(-1.0, 1.0, q.y > root.y);
		let s = vec2f(q.x - root.x, (q.y - root.y) * side);
		let asymmetry = hash(vec2f(fj + side * 7.1, seed + 9.2));
		let branchLen = len * 0.33 * pow(1.0 - at, 0.65) * mix(0.64, 1.20, asymmetry);
		let dir = vec2f(0.5, 0.8660254);
		let d = segment(s, vec2f(0.0), dir * branchLen);
		let along = clamp(dot(s, dir) / branchLen, 0.0, 1.0);
		let width = (0.22 - at * 0.15) * (1.0 - along * 0.8);
		let branch = 1.0 - smoothstep(width, width + aa, d);
		let powder = (1.0 - smoothstep(0.25, 1.8 + (1.0 - at) * 0.8, d)) * (1.0 - along * 0.65);
		body = max(body, max(branch * 0.85, powder * 0.44));
		crystal = max(crystal, max(branch * (0.30 + 0.26 * along), powder * 0.28));
		let normal = vec2f(-dir.y, dir.x);
		let toothSpacing = max(1.5, branchLen * 0.16);
		let tooth = clamp(floor(dot(s, dir) / toothSpacing + 0.5), 1.0, 5.0);
		let toothNoise = hash(vec2f(tooth + fj * 9.1, seed + side * 2.7));
		let toothRoot = dir * (tooth + (toothNoise - 0.5) * 0.30) * toothSpacing;
		let toothSide = select(-1.0, 1.0, dot(s, normal) > 0.0);
		let toothDir = dir * 0.5 + normal * toothSide * 0.8660254;
		let toothLen = branchLen * (0.30 - tooth * 0.035) * mix(0.55, 1.35, toothNoise);
		let needle = 1.0 - smoothstep(0.055, 0.055 + aa * 0.85, segment(s, toothRoot, toothRoot + toothDir * toothLen));
		body = max(body, needle * 0.48);
		crystal = max(crystal, needle * mix(0.25, 0.64, toothNoise));
	}
	let granule = noise(q * vec2f(1.2, 0.85) + seed);
	return vec2f(body * (0.60 + granule * 0.40), crystal * smoothstep(0.12, 0.74, granule));
}

fn winter_ice(px: vec2f, size: vec2f, dark: bool, rim: f32, distance: f32) -> Acc {
	var acc = Acc(vec3f(0.0), 0.0);
	let silver = vec3f(0.83, 0.92, 0.97);
	let film = exp(-max(-distance, 0.0) / 4.0) * noise(px * vec2f(0.16, 0.41));
	acc = over(acc, select(vec3f(0.51, 0.65, 0.73), silver, dark), film * select(0.15, 0.13, dark));
	acc = over(acc, silver, rim * (0.20 + params.state.x * 0.08));
	var frost = vec2f(0.0);
	for (var i = 0; i < 4; i = i + 1) {
		let corner = vec2f(f32(i % 2), f32(i / 2));
		let h = hash(corner + vec2f(17.3, 9.1));
		let q = mix(px, size - px, corner) - vec2f(5.0 + h * 3.0, 6.0 + h * 2.0);
		let angle = (h - 0.4) * 0.20;
		let rotated = vec2f(q.x * cos(angle) + q.y * sin(angle), -q.x * sin(angle) + q.y * cos(angle));
		let horizontal = ice_frond(rotated, 28.0 + h * 26.0, 8.1 + h * 19.0);
		let vertical = ice_frond(q.yx, 15.0 + h * 18.0, 37.7 + h * 12.0);
		frost = max(frost, max(horizontal, vertical));
	}
	acc = over(acc, vec3f(0.37, 0.51, 0.60), frost.x * select(0.24, 0.08, dark));
	acc = over(acc, silver, frost.x * select(0.26, 0.33, dark));
	acc = over(acc, vec3f(0.96, 0.98, 1.0), frost.y * select(0.42, 0.58, dark));
	return acc;
}

@fragment
fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
	let size = max(params.viewport.xy, vec2f(1.0));
	let px = uv * size;
	let r = min(params.shape.x, min(size.x, size.y) * 0.5);
	let d = rounded_rect(px, size, r);
	let aa = 0.55 / max(params.viewport.z, 1.0);
	let inside = 1.0 - smoothstep(-1.6 - aa, -1.6 + aa, d);
	let edge = min(min(px.x, size.x - px.x), min(px.y, size.y - px.y));
	let mask = inside * (1.0 - smoothstep(7.0, params.shape.y, edge));
	if (mask < 0.001) { return vec4f(0.0); }
	let dark = params.state.y > 0.5;
	let season = i32(round(params.state.z));
	let t = select(12.0, params.viewport.w, params.state.w > 0.5);
	let rim = exp(-pow((d + 2.9) / 0.70, 2.0));
	var acc = Acc(vec3f(0.0), 0.0);
	if (season == 0) {
		acc = spring_glass(px, size, t, dark, rim);
	} else if (season == 1) {
		acc = summer_moon(px, size, t, dark, rim);
	} else if (season == 2) {
		acc = autumn_paper(px, size, dark, rim);
	} else {
		acc = winter_ice(px, size, dark, rim, d);
	}
	acc = over(acc, params.tint.rgb, rim * params.state.x * 0.12);
	let lightDelta = (px - params.shape.zw * size) / vec2f(max(size.x * 0.24, 70.0), max(size.y * 0.95, 80.0));
	let reflection = exp(-dot(lightDelta, lightDelta));
	let bevel = exp(-max(-d - 2.0, 0.0) / 4.0);
	acc = over(acc, select(vec3f(1.0), vec3f(0.80, 0.90, 0.96), dark),
		reflection * (rim * 0.17 + bevel * 0.045));
	return vec4f(acc.c * mask, acc.a * mask);
}
