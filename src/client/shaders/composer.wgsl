// 四时 · 自然气候：春雨窗痕 / 星夜流萤 / 银杏金风 / 自然窗霜。
//
// 世界天气保持一张表面；输入卡另有独立的局部材质。四季使用各自的物质线索：
// 春雨与窗珠、夏夜的远星与游萤、卷曲的银杏叶、冬季的细雪与静态霜晶。
// 中央文字留白；所有尺寸以 CSS px 计，明暗只改变光色与材质响应。
//
// 坐标约定：uv 原点左上、v 向下；px = uv * viewport.xy，单位是 CSS 像素。

struct Params {
	// xy = 表面 CSS 尺寸，z = dpr，w = 秒级时间
	viewport: vec4f,
	// z = 明暗 0/1，w = 输入框顶沿(px)；xy 保留未用
	motion: vec4f,
	// z = 会话文本列半宽(px)；w = 文本列中心(px)
	pointer: vec4f,
	// rgb = 当季品牌色
	accent: vec4f,
	// x = 季节 0..3，y = 强度，z = 干燥度，w = 冬季飘雪量（宿主为 1）
	climate: vec4f,
	// 输入卡相对表面的 xy / 宽高，CSS px；宽高为 0 时不绘制卡片霜。
	composer: vec4f,
};

@group(0) @binding(0) var<uniform> params: Params;

const PI: f32 = 3.1415927;
const TAU: f32 = 6.2831853;

// 冬季材质参数：尺寸均为 CSS px；霜与积雪没有时间参数。
const SNOW_FAR_CELL: vec2f = vec2f(46.0, 66.0);
const SNOW_MID_CELL: vec2f = vec2f(78.0, 112.0);
const SNOW_NEAR_CELL: vec2f = vec2f(166.0, 218.0);
const FROST_PITCH: f32 = 152.0;
const FROST_REACH: f32 = 112.0;
const INPUT_FROST_BAND: f32 = 26.0;
const ICE_WHITE: vec3f = vec3f(0.94, 0.965, 0.97);
const ICE_SHADOW: vec3f = vec3f(0.51, 0.60, 0.65);
const SNOW_SCATTER: vec3f = vec3f(0.64, 0.70, 0.73);

const RAIN_FINE_CELL: vec2f = vec2f(34.0, 86.0);
const RAIN_MID_CELL: vec2f = vec2f(68.0, 142.0);
const RAIN_NEAR_CELL: vec2f = vec2f(146.0, 226.0);
const RAIN_SILVER: vec3f = vec3f(0.71, 0.78, 0.74);
const WET_SHADOW: vec3f = vec3f(0.32, 0.44, 0.39);
const NIGHT_MIST: vec3f = vec3f(0.20, 0.31, 0.43);
const FIREFLY_AMBER: vec3f = vec3f(0.82, 0.85, 0.34);
const LEAF_OCHRE: vec3f = vec3f(0.69, 0.47, 0.19);
const LEAF_GOLD: vec3f = vec3f(0.83, 0.67, 0.32);

struct Acc {
	c: vec3f,
	a: f32,
};

struct Rain {
	body: f32,
	head: f32,
};

struct Bead {
	cover: f32,
	rim: f32,
	spec: f32,
	caustic: f32,
};

struct Ripple {
	ring: f32,
	trough: f32,
	splash: f32,
};

struct LeafShape {
	cover: f32,
	vein: f32,
	rim: f32,
	tone: f32,
};

struct FrostShape {
	body: f32,
	crystal: f32,
};

// ---------------------------------------------------------------- 基础

fn hash21(p: vec2f) -> f32 {
	var q = fract(p * vec2f(0.1031, 0.1030));
	q = q + dot(q, q.yx + 33.33);
	return fract((q.x + q.y) * q.x);
}

fn hash22(p: vec2f) -> vec2f {
	return vec2f(hash21(p), hash21(p + vec2f(19.19, 7.77)));
}

fn vnoise(p: vec2f) -> f32 {
	let i = floor(p);
	let f = fract(p);
	let u = f * f * (3.0 - 2.0 * f);
	let a = hash21(i);
	let b = hash21(i + vec2f(1.0, 0.0));
	let c = hash21(i + vec2f(0.0, 1.0));
	let d = hash21(i + vec2f(1.0, 1.0));
	return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

fn fbm(p: vec2f) -> f32 {
	var total = 0.0;
	var amp = 0.5;
	var q = p;
	for (var i = 0; i < 4; i = i + 1) {
		total = total + vnoise(q) * amp;
		q = q * 2.03 + vec2f(17.3, 9.1);
		amp = amp * 0.5;
	}
	return total;
}

fn rot2(a: f32) -> mat2x2f {
	let c = cos(a);
	let s = sin(a);
	return mat2x2f(c, s, -s, c);
}

fn sd_seg(p: vec2f, a: vec2f, b: vec2f) -> f32 {
	let pa = p - a;
	let ba = b - a;
	let h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-5), 0.0, 1.0);
	return length(pa - ba * h);
}

fn over(acc: Acc, col: vec3f, alpha: f32) -> Acc {
	var out: Acc;
	let a = clamp(alpha, 0.0, 1.0);
	out.a = a + acc.a * (1.0 - a);
	out.c = col * a + acc.c * (1.0 - a);
	return out;
}

// ---------------------------------------------------------------- 遮罩

// 会话列：中央文本列留白，天气只活在页边、页顶与输入框周围。
// 文本列几何由宿主 CSS 变量 --dsh-chat-content-width 实测传入（pointer.z/w），
// 读不到时退回按表面比例估算，窄窗和侧栏宽度变化都不会压到正文。
// 画布盖在正文之上，所以页顶的雾也必须用 side 收进两侧，不能整幅压到文字上。
// motion.w 是输入框顶沿：线以下没有正文，中央留白解除，天气连续铺进案头。
fn conversation_mask(px: vec2f, size: vec2f) -> f32 {
	var half = params.pointer.z;
	if (half < 120.0) {
		half = min(size.x * 0.32, 420.0);
	}
	half = min(half, size.x * 0.5 - 8.0);
	let center = select(size.x * 0.5, params.pointer.w, params.pointer.w > 0.0);
	let cx = abs(px.x - center);
	let side = smoothstep(half + 6.0, half + 96.0, cx);
	let top = (1.0 - smoothstep(40.0, 170.0, px.y)) * side;
	var bottom = smoothstep(size.y - 220.0, size.y - 50.0, px.y) * side;
	let composerTop = params.motion.w;
	if (composerTop > 1.0) {
		// 上沿前 20px 开始起势，越过上沿 24px 后完全放开；这一带没有正文。
		bottom = smoothstep(composerTop - 20.0, composerTop + 24.0, px.y);
	}
	return max(max(side, top), bottom);
}

fn edge_wash(px: vec2f, size: vec2f) -> f32 {
	let ex = 1.0 - smoothstep(0.0, size.x * 0.22, min(px.x, size.x - px.x));
	let ey = 1.0 - smoothstep(0.0, size.y * 0.26, min(px.y, size.y - px.y));
	return max(ex * 0.7, ey * 0.9);
}

// ---------------------------------------------------------------- 细雨

// 经过剪切的连续粒子格：相邻格查询保证雨丝越界时完整；随机长度、间距与曝光。
fn rain_layer(px: vec2f, t: f32, seed: f32, cell: vec2f, lens: vec2f, speed: f32, width: f32, slant: f32) -> Rain {
	var out = Rain(0.0, 0.0);
	let wind = 6.0 * sin(t * 0.19) + 2.5 * sin(t * 0.47);
	let q = vec2f(px.x - px.y * slant - wind, px.y - t * speed);
	let id = floor(q / cell);
	let aa = 0.50 / max(params.viewport.z, 1.0);
	for (var y = -1; y <= 1; y = y + 1) {
		for (var x = -1; x <= 1; x = x + 1) {
			let key = id + vec2f(f32(x), f32(y));
			let h = hash22(key + vec2f(seed, seed * 4.7));
			if (h.x < 0.36) { continue; }
			let center = (key + 0.18 + h * 0.64) * cell;
			let p = q - center;
			let len = mix(lens.x, lens.y, hash21(key + seed + 29.1));
			if (abs(p.x) > width + 2.0 || abs(p.y) > len * 0.5 + 2.0) { continue; }
			let along = clamp(p.y / len + 0.5, 0.0, 1.0);
			let taper = sin(along * PI) * 0.60 + 0.40;
			let body = (1.0 - smoothstep(width * taper, width * taper + aa, abs(p.x)))
				* (1.0 - smoothstep(len * 0.5 - 0.5, len * 0.5 + 0.5, abs(p.y)));
			let exposure = (0.34 + h.y * 0.66) * (0.28 + along * 0.72);
			out.body = max(out.body, body * exposure);
			out.head = max(out.head, body * exposure * smoothstep(0.65, 1.0, along));
		}
	}
	return out;
}

// ---------------------------------------------------------------- 窗上水珠

// 水珠保持重力方向；主体几乎透明，接触暗缘、偏上弧光与下方短焦散提供体积。
// 小珠固定在玻璃上，稀少的大珠缓慢下滑，均查询邻格而非裁切在各自单元内。
fn bead_field(px: vec2f, t: f32, seed: f32, cell: f32, rmin: f32, rmax: f32, speed: f32) -> Bead {
	var out = Bead(0.0, 0.0, 0.0, 0.0);
	let q = px - vec2f(0.0, t * speed);
	let id = floor(q / cell);
	let aa = 0.48 / max(params.viewport.z, 1.0);
	for (var y = -1; y <= 1; y = y + 1) {
		for (var x = -1; x <= 1; x = x + 1) {
			let key = id + vec2f(f32(x), f32(y));
			let h = hash22(key + vec2f(seed, 7.3));
			if (h.x < 0.46) { continue; }
			let center = (key + 0.19 + h * 0.62) * cell;
			let radius = mix(rmin, rmax, h.y * h.y);
			let p = q - center;
			if (max(abs(p.x), abs(p.y)) > radius * 2.1 + 2.0) { continue; }
			let stretch = 1.04 + h.y * 0.28 + min(speed * 0.13, 0.35);
			var e = p / vec2f(radius, radius * stretch);
			e.x = e.x * (1.0 + max(-e.y, 0.0) * 0.13);
			let rr = length(e);
			let cover = 1.0 - smoothstep(1.0 - aa / radius, 1.0 + aa / radius, rr);
			let fresnel = pow(clamp(rr, 0.0, 1.0), 4.0);
			let arc = abs(length((e + vec2f(0.18, 0.23)) / vec2f(0.76, 0.80)) - 0.67);
			let spec = (1.0 - smoothstep(0.06, 0.23, arc)) * (1.0 - smoothstep(-0.08, 0.25, e.y)) * smoothstep(0.15, 0.8, -e.x);
			let ca = exp(-dot((e - vec2f(0.12, 1.13)) / vec2f(0.40, 0.20), (e - vec2f(0.12, 1.13)) / vec2f(0.40, 0.20)) * 2.0);
			out.cover = max(out.cover, cover * (0.18 + fresnel * 0.15));
			out.rim = max(out.rim, fresnel * cover * (0.45 + clamp(e.y, 0.0, 1.0) * 0.55));
			out.spec = max(out.spec, spec * cover);
			out.caustic = max(out.caustic, ca * (1.0 - cover * 0.8));
		}
	}
	return out;
}

// ---------------------------------------------------------------- 池面与雨点

// 雨点分散在一个平面里，周期错开；波前向外传播并衰减，双环相隔少量相位。
fn ripple_field(px: vec2f, t: f32, seed: f32, cell: f32) -> Ripple {
	var out = Ripple(0.0, 0.0, 0.0);
	let q = vec2f(px.x, px.y * 3.3);
	let id = floor(q / cell);
	for (var y = -1; y <= 1; y = y + 1) {
		for (var x = -1; x <= 1; x = x + 1) {
			let key = id + vec2f(f32(x), f32(y));
			let h = hash22(key + vec2f(seed, 4.7));
			if (h.x < 0.72) { continue; }
			let center = (key + 0.5 + (h - 0.5) * 0.46) * cell;
			let cycle = t * (0.15 + h.y * 0.08) + h.x * 7.0;
			let phase = fract(cycle);
			let radius = 3.0 + phase * cell * 0.36;
			let d = length(q - center) - radius;
			let fade = smoothstep(0.0, 0.12, phase) * pow(1.0 - phase, 2.0);
			let ring = (1.0 - smoothstep(0.35, 1.4, abs(d))) + (1.0 - smoothstep(0.2, 1.1, abs(d + 4.5))) * 0.3;
			out.ring = max(out.ring, ring * fade);
			out.trough = max(out.trough, (1.0 - smoothstep(0.0, 2.2, abs(d + 1.8))) * fade);
			out.splash = max(out.splash, exp(-dot(q - center, q - center) * 0.16) * (1.0 - smoothstep(0.0, 0.08, phase)));
		}
	}
	return out;
}

fn spring_weather(px: vec2f, size: vec2f, t: f32, dark: bool) -> Acc {
	var acc = Acc(vec3f(0.0), 0.0);
	let ew = edge_wash(px, size);
	let wet = fbm(px * vec2f(0.012, 0.018) + vec2f(7.1, 3.4));
	let damp = smoothstep(0.36, 0.78, wet) * ew;
	acc = over(acc, WET_SHADOW, damp * select(0.075, 0.045, dark));
	let farRain = rain_layer(px, t, 5.7, RAIN_FINE_CELL, vec2f(4.0, 11.0), 152.0, 0.12, 0.10);
	let midRain = rain_layer(px, t, 17.3, RAIN_MID_CELL, vec2f(9.0, 22.0), 218.0, 0.22, 0.12);
	let nearRain = rain_layer(px, t, 37.1, RAIN_NEAR_CELL, vec2f(15.0, 32.0), 302.0, 0.34, 0.14);
	let rain = farRain.body * 0.23 + midRain.body * 0.43 + nearRain.body * 0.28;
	let glint = farRain.head * 0.10 + midRain.head * 0.14 + nearRain.head * 0.12;
	acc = over(acc, select(vec3f(0.43, 0.53, 0.48), RAIN_SILVER, dark), rain);
	acc = over(acc, vec3f(0.89, 0.93, 0.89), glint * 0.40);
	let beads = bead_field(px, t, 11.7, 64.0, 1.2, 3.5, 0.0);
	let sliding = bead_field(px, t, 29.3, 168.0, 3.2, 6.4, 2.6);
	let wetInk = select(vec3f(0.39, 0.51, 0.46), vec3f(0.10, 0.25, 0.20), dark);
	acc = over(acc, wetInk, beads.cover * 0.15 + beads.rim * 0.27 + sliding.cover * 0.22 + sliding.rim * 0.34);
	acc = over(acc, vec3f(0.87, 0.94, 0.90), beads.spec * 0.46 + sliding.spec * 0.56);
	acc = over(acc, RAIN_SILVER, beads.caustic * 0.18 + sliding.caustic * 0.22);
	if (px.y > size.y - 110.0) {
		let ripple = ripple_field(px, t, 19.1, 126.0);
		let floorMask = smoothstep(size.y - 110.0, size.y - 45.0, px.y);
		acc = over(acc, WET_SHADOW, ripple.trough * floorMask * 0.09);
		acc = over(acc, RAIN_SILVER, (ripple.ring * 0.22 + ripple.splash * 0.12) * floorMask);
	}
	return acc;
}

// ---------------------------------------------------------------- 银杏

// 叶片与叶柄在同一局部坐标连续相接；光与细脉随叶片一起卷曲和翻转。
fn ginkgo(px: vec2f, center: vec2f, radius: f32, angle: f32, flip: f32, seed: f32, blur: f32) -> LeafShape {
	var out = LeafShape(0.0, 0.0, 0.0, 0.0);
	var q = rot2(-angle) * (px - center) / radius;
	q.x = q.x / max(0.12, abs(cos(flip)));
	if (max(abs(q.x), abs(q.y)) > 1.5) { return out; }
	q.y = q.y + 0.08 * sin(q.x * 3.8 + seed) * sin(flip);
	let v = q - vec2f(0.0, 0.20);
	let r = length(v);
	let a = atan2(v.x, -v.y);
	let rimR = 1.0 + 0.014 * sin(a * 17.0 + seed) + 0.006 * sin(a * 31.0 + seed * 2.1)
		- 0.18 * exp(-pow(a / 0.17, 2.0));
	let aa = (0.52 / max(params.viewport.z, 1.0) + blur) / radius;
	let fan = (1.0 - smoothstep(rimR - aa, rimR + aa, r)) * (1.0 - smoothstep(1.20 - aa, 1.20 + aa, abs(a)));
	let stemD = sd_seg(q, vec2f(0.0, 0.19), vec2f(0.07, 0.72));
	let stem = 1.0 - smoothstep(0.018, 0.018 + aa, stemD);
	out.cover = max(fan, stem);
	if (out.cover < 0.001) { return out; }
	let fineVein = 1.0 - smoothstep(0.05, min(0.85, aa * 24.0 + 0.08), abs(sin(a * 23.0 + sin(r * 8.0) * 0.35)));
	out.vein = fineVein * smoothstep(0.12, 0.75, r) * fan * smoothstep(7.0, 16.0, radius);
	let sideLight = clamp(0.45 - q.x * 0.28 - q.y * 0.2 + sin(flip) * 0.23, 0.12, 0.96);
	out.rim = (1.0 - smoothstep(aa * 0.4, aa * 2.0, abs(r - rimR))) * fan * sideLight;
	let mottle = fbm(q * 6.5 + vec2f(seed, 4.7));
	out.tone = clamp(0.44 + sideLight * 0.4 + (mottle - 0.45) * 0.4, 0.25, 1.0);
	return out;
}

fn autumn_leaf(acc: Acc, px: vec2f, center: vec2f, radius: f32, angle: f32, flip: f32, seed: f32, opacity: f32, blur: f32) -> Acc {
	var result = acc;
	if (max(abs(px.x - center.x), abs(px.y - center.y)) > radius * 1.6 + blur) { return result; }
	let leaf = ginkgo(px, center, radius, angle, flip, seed, blur);
	let ochre = mix(LEAF_OCHRE, LEAF_GOLD, hash21(vec2f(seed, 7.3)));
	let tone = ochre * (0.70 + leaf.tone * 0.42);
	result = over(result, tone, leaf.cover * opacity);
	result = over(result, vec3f(0.29, 0.21, 0.09), leaf.vein * opacity * 0.20);
	result = over(result, vec3f(0.94, 0.79, 0.43), leaf.rim * opacity * 0.18);
	return result;
}

fn autumn_weather(px: vec2f, size: vec2f, t: f32, dark: bool) -> Acc {
	var acc = Acc(vec3f(0.0), 0.0);
	let fiber = fbm(px * vec2f(0.015, 0.16));
	acc = over(acc, vec3f(0.47, 0.34, 0.17), smoothstep(0.52, 0.82, fiber) * edge_wash(px, size) * 0.035);
	for (var i = 0; i < 16; i = i + 1) {
		let fi = f32(i);
		let h = hash22(vec2f(fi, 4.1));
		let h2 = hash22(vec2f(fi, 9.7));
		let depth = h.y;
		let radius = mix(7.0, 25.0, depth);
		let speed = mix(17.0, 34.0, depth);
		let y = fract(h2.y + t * speed / (size.y + 160.0)) * (size.y + 160.0) - 80.0;
		let edge = -20.0 + fract(h.x * 7.31 + h2.y) * min(270.0, size.x * 0.28);
		let sway = sin(t * (0.24 + h.x * 0.15) + h2.y * TAU) * (9.0 + depth * 14.0)
			+ sin(t * 0.61 + h.x * 17.0) * 3.0;
		let x = select(edge + sway, size.x - edge - sway, h2.x > 0.5);
		let angle = h.x * TAU + sin(t * 0.42 + h2.y * TAU) * 0.48 + t * 0.06;
		let flip = h2.y * TAU + t * (0.32 + h2.x * 0.18);
		let blur = select(0.0, 0.65, depth < 0.24);
		acc = autumn_leaf(acc, px, vec2f(x, y), radius, angle, flip, h.x * 31.0, mix(0.40, 0.78, depth) * select(1.0, 0.9, dark), blur);
	}
	// 停在页脚角落的几片枯叶没有时间依赖，只有落地的叶才有贴地阴影。
	if (px.y > size.y - 45.0) {
		for (var i = 0; i < 8; i = i + 1) {
			let fi = f32(i);
			let h = hash22(vec2f(fi, 33.7));
			let edge = 3.0 + h.x * min(180.0, size.x * 0.24);
			let center = vec2f(select(edge, size.x - edge, i >= 4), size.y - 1.0 - h.y * 10.0);
			let radius = 11.0 + h.x * 10.0;
			let angle = (h.y - 0.5) * 2.8;
			let shadow = ginkgo(px, center + vec2f(1.2, 1.5), radius, angle, 0.35, h.x * 17.0, 1.3);
			acc = over(acc, vec3f(0.16, 0.12, 0.07), shadow.cover * 0.12);
			acc = autumn_leaf(acc, px, center, radius, angle, 0.35, h.x * 17.0, 0.56, 0.0);
		}
	}
	return acc;
}

// ---------------------------------------------------------------- 雪

// 六出结构只留给少数合焦的小冰片。按 60° 折叠，有限边界，无光晕。
fn snow_crystal(p: vec2f, radius: f32, angle: f32, seed: f32) -> f32 {
	let q = rot2(-angle) * p / radius;
	let sector = floor((atan2(q.y, q.x) + PI / 6.0) / (PI / 3.0));
	let folded = rot2(-sector * PI / 3.0) * q;
	let f = vec2f(folded.x, abs(folded.y));
	let tip = mix(0.82, 1.0, seed);
	var d = sd_seg(f, vec2f(0.0), vec2f(tip, 0.0));
	d = min(d, sd_seg(f, vec2f(0.36, 0.0), vec2f(0.63, 0.27)));
	d = min(d, sd_seg(f, vec2f(0.62, 0.0), vec2f(0.79, 0.17)));
	let aa = 0.55 / (radius * max(params.viewport.z, 1.0));
	return (1.0 - smoothstep(0.045, 0.045 + aa, d)) * (1.0 - smoothstep(0.92, 1.08, length(q)));
}

// 无限平移的随机粒子格。查询邻格，粒子跨格时仍完整，不截断/重生闪烁。
// xy 输出散射主体 / 合焦细芯；三层的尺寸、速度、虚焦、透明度均不同。
fn snowfall_layer(px: vec2f, t: f32, seed: f32, cell: vec2f, radiusRange: vec2f, speed: f32, depth: f32) -> vec2f {
	let wind = (t * 6.2 + 16.0 * sin(t * 0.13) + 5.0 * sin(t * 0.37)) * depth;
	let advected = px - vec2f(wind, t * speed);
	let id = floor(advected / cell);
	var out = vec2f(0.0);
	for (var y = -1; y <= 1; y = y + 1) {
		for (var x = -1; x <= 1; x = x + 1) {
			let key = id + vec2f(f32(x), f32(y));
			let h = hash22(key + vec2f(seed, seed * 3.7));
			if (h.x < 0.22) { continue; }
			let h2 = hash22(key + vec2f(seed + 43.1, 17.7));
			let radius = mix(radiusRange.x, radiusRange.y, h.y * h.y);
			var center = (key + 0.18 + h * 0.64) * cell;
			center.x = center.x + sin(t * (0.42 + h2.x * 0.38) + h.x * TAU) * (3.0 + depth * 5.0);
			center.y = center.y + sin(t * 0.63 + h2.y * TAU) * depth * 2.4;
			var q = advected - center;
			if (max(abs(q.x), abs(q.y)) > radius * 2.5 + 3.0) { continue; }
			q = rot2(h2.x * TAU + t * (h2.y - 0.5) * 0.5) * q;
			q.x = q.x / (0.72 + 0.28 * abs(sin(t * 0.71 + h.y * TAU)));
			let soft = select(0.45, 1.7, depth > 1.4);
			let r = length(q);
			let lobe = 1.0 + 0.10 * sin(atan2(q.y, q.x) * 3.0 + h.x * TAU);
			var body = 1.0 - smoothstep(radius * 0.12, radius * lobe + soft, r);
			var core = 1.0 - smoothstep(0.0, radius * 0.62, length(q + vec2f(radius * 0.18)));
			if (depth > 1.4 && h2.x > 0.72) {
				body = snow_crystal(q, radius, t * 0.13, h.y);
				core = body * 0.8;
			} else if (depth > 1.4) {
				core = core * 0.20;
			}
			let opacity = mix(0.42, 0.90, h2.y);
			out = max(out, vec2f(body, core) * opacity);
		}
	}
	return out;
}

fn frost_merge(a: FrostShape, b: FrostShape) -> FrostShape {
	return FrostShape(max(a.body, b.body), max(a.crystal, b.crystal));
}

// 一片羽状枝晶：弯曲渐细的主干 + 双侧分枝 + 每根分枝上的二级霜针。
// 每片只在自己的小包围盒内求值；霜针位置解析定位，不递归遍历所有细针。
fn frost_frond(q: vec2f, len: f32, seed: f32) -> FrostShape {
	var out = FrostShape(0.0, 0.0);
	if (q.x < -2.0 || q.x > len + 2.0 || abs(q.y) > len * 0.38 + 3.0) { return out; }
	let aa = 0.58 / max(params.viewport.z, 1.0);
	let u = clamp(q.x / len, 0.0, 1.0);
	let bend = sin(u * 2.6 + seed) - sin(seed);
	let trunkY = bend * len * 0.035;
	let trunkWidth = mix(0.38, 0.055, u);
	let endMask = smoothstep(-aa, aa, q.x) * (1.0 - smoothstep(len - aa, len + aa, q.x));
	out.body = (1.0 - smoothstep(trunkWidth, trunkWidth + aa, abs(q.y - trunkY))) * endMask;
	out.crystal = out.body * 0.60;
	for (var j = 0; j < 8; j = j + 1) {
		let fj = f32(j);
		let h = hash22(vec2f(fj + seed * 5.3, seed));
		let at = 0.12 + fj * 0.102 + (h.x - 0.5) * 0.035;
		let root = vec2f(at * len, (sin(at * 2.6 + seed) - sin(seed)) * len * 0.035);
		let side = select(-1.0, 1.0, q.y > root.y);
		let s = vec2f(q.x - root.x, (q.y - root.y) * side);
		let asymmetry = hash21(vec2f(fj + side * 7.1, seed + 9.2));
		let branchLen = len * 0.33 * pow(1.0 - at, 0.65) * mix(0.64, 1.20, asymmetry);
		let dir = vec2f(0.5, 0.8660254);
		let d = sd_seg(s, vec2f(0.0), dir * branchLen);
		let along = clamp(dot(s, dir) / branchLen, 0.0, 1.0);
		let width = (0.25 - at * 0.15) * (1.0 - along * 0.8);
		let branch = 1.0 - smoothstep(width, width + aa, d);
		let powder = (1.0 - smoothstep(0.25, 1.8 + (1.0 - at) * 0.8, d)) * (1.0 - along * 0.65);
		out.body = max(out.body, max(branch * 0.85, powder * 0.52));
		out.crystal = max(out.crystal, max(branch * (0.30 + 0.26 * along), powder * 0.32));
		let normal = vec2f(-dir.y, dir.x);
		let toothSpacing = max(1.5, branchLen * 0.16);
		let tooth = clamp(floor(dot(s, dir) / toothSpacing + 0.5), 1.0, 5.0);
		let toothNoise = hash21(vec2f(tooth + fj * 9.1, seed + side * 2.7));
		let toothRoot = dir * (tooth + (toothNoise - 0.5) * 0.30) * toothSpacing;
		let toothSide = select(-1.0, 1.0, dot(s, normal) > 0.0);
		let toothDir = dir * 0.5 + normal * toothSide * 0.8660254;
		let toothLen = branchLen * (0.30 - tooth * 0.035) * mix(0.55, 1.35, toothNoise);
		let needleD = sd_seg(s, toothRoot, toothRoot + toothDir * toothLen);
		let needle = 1.0 - smoothstep(0.055, 0.055 + aa * 0.85, needleD);
		out.body = max(out.body, needle * 0.48);
		out.crystal = max(out.crystal, needle * mix(0.25, 0.64, toothNoise));
	}
	let granule = vnoise(q * vec2f(1.2, 0.85) + seed);
	let featherWidth = len * 0.24 * pow(1.0 - u, 0.7) * smoothstep(0.0, 0.14, u);
	let feather = (1.0 - smoothstep(featherWidth * 0.4, featherWidth + aa, abs(q.y - trunkY))) * endMask;
	let rime = feather * smoothstep(0.25, 0.78, granule);
	return FrostShape(max(out.body * (0.74 + granule * 0.26), rime * 0.48), max(out.crystal * smoothstep(0.12, 0.74, granule), rime * 0.25));
}

// 冷边上的稀疏凝结核：密度、偏转、长度彼此独立，右/左/下沿使用不同种子。
fn frost_edge(p: vec2f, seed: f32, reach: f32) -> FrostShape {
	var out = FrostShape(0.0, 0.0);
	if (p.x > reach + 8.0 || p.x < -4.0) { return out; }
	let cell = floor(p.y / FROST_PITCH);
	for (var n = -1; n <= 1; n = n + 1) {
		let id = cell + f32(n);
		let h = hash22(vec2f(id, seed));
		if (h.x < 0.25) { continue; }
		let root = vec2f(-5.0, (id + 0.18 + h.y * 0.64) * FROST_PITCH);
		let q = p - root;
		if (abs(q.y) > reach + 12.0) { continue; }
		for (var k = 0; k < 3; k = k + 1) {
			let fk = f32(k);
			let h2 = hash22(vec2f(id * 3.7 + fk, seed + 13.1));
			let angle = -0.85 + fk * 0.75 + (h2.x - 0.5) * 0.48;
			let len = reach * mix(0.38, 1.0, h2.y) * mix(0.72, 1.0, h.y);
			let frond = frost_frond(rot2(-angle) * q, len, h2.x * 17.0 + seed);
			out = frost_merge(out, frond);
		}
	}
	// 冷边的细小霜簇填补大枝间的空隙，避免出现等距的花束。
	if (p.x < reach * 0.34) {
		let finePitch = FROST_PITCH * 0.31;
		let fineCell = floor(p.y / finePitch);
		for (var n = -1; n <= 1; n = n + 1) {
			let id = fineCell + f32(n);
			let h = hash22(vec2f(id, seed + 53.7));
			let q = p - vec2f(-2.0, (id + 0.2 + h.x * 0.6) * finePitch);
			let small = frost_frond(rot2((h.y - 0.5) * 2.0) * q, reach * mix(0.14, 0.34, h.x), seed + id);
			out = frost_merge(out, FrostShape(small.body * 0.72, small.crystal * 0.6));
		}
	}
	return out;
}

fn composer_distance(px: vec2f) -> f32 {
	let half = params.composer.zw * 0.5;
	let radius = min(18.0, min(half.x, half.y));
	let q = abs(px - params.composer.xy - half) - half + radius;
	return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - radius;
}

fn composer_text_mask(px: vec2f) -> f32 {
	if (min(params.composer.z, params.composer.w) < 1.0) { return 1.0; }
	return 1.0 - smoothstep(2.0, INPUT_FROST_BAND, -composer_distance(px));
}

fn composer_frost(px: vec2f) -> FrostShape {
	var out = FrostShape(0.0, 0.0);
	if (min(params.composer.z, params.composer.w) < 1.0) { return out; }
	let d = composer_distance(px);
	if (d > 1.5 || d < -INPUT_FROST_BAND) { return out; }
	let local = px - params.composer.xy;
	for (var k = 0; k < 4; k = k + 1) {
		let corner = vec2f(f32(k % 2), f32(k / 2));
		let q = mix(local, params.composer.zw - local, corner) - vec2f(8.0);
		if (min(q.x, q.y) < -6.0 || max(q.x, q.y) > 74.0) { continue; }
		let h = hash22(corner + vec2f(6.3, 2.7));
		let a = frost_frond(rot2(-0.10 - h.x * 0.12) * q, 46.0 + h.y * 24.0, h.x * 27.0);
		let b = frost_frond(rot2(-1.38 - h.y * 0.10) * q, 30.0 + h.x * 20.0, h.y * 19.0);
		out = frost_merge(out, frost_merge(a, b));
	}
	let clip = 1.0 - smoothstep(-0.5, 1.5, d);
	return FrostShape(out.body * clip, out.crystal * clip);
}

// 窗台上的薄粉雪，厚度不随视口高度变化；轮廓、颗粒完全静止。
fn snow_ridge(px: vec2f, size: vec2f) -> vec2f {
	if (px.y < size.y - 24.0) { return vec2f(0.0); }
	let coarse = fbm(vec2f(px.x * 0.018, 7.3));
	let height = 3.0 + coarse * 9.0 + pow(vnoise(vec2f(px.x * 0.006, 3.1)), 3.0) * 7.0;
	let grain = vnoise(px * 0.92);
	let d = px.y - size.y + height + (grain - 0.5) * 1.2;
	let body = smoothstep(-0.65, 0.85, d);
	let crest = (1.0 - smoothstep(0.2, 1.2, abs(d))) * (0.55 + grain * 0.45);
	return vec2f(body * (0.66 + grain * 0.34), crest);
}

fn winter_weather(px: vec2f, size: vec2f, t: f32, dark: bool) -> Acc {
	var acc = Acc(vec3f(0.0), 0.0);
	let edgeX = min(px.x, size.x - px.x);
	let edgeY = min(px.y, size.y - px.y);
	let coldEdge = min(edgeX, edgeY * 1.7);
	let coverageNoise = fbm(vec2f(px.x * 0.027, px.y * 0.018));
	let depth = 8.0 + coverageNoise * coverageNoise * 62.0;
	let film = (1.0 - smoothstep(0.0, depth, coldEdge)) * (0.35 + coverageNoise * 0.65);
	let micro = smoothstep(0.44, 0.80, vnoise(px * 0.84));
	let shade = select(ICE_SHADOW, vec3f(0.30, 0.39, 0.44), dark);
	acc = over(acc, shade, film * select(0.14, 0.10, dark));
	acc = over(acc, ICE_WHITE, film * micro * select(0.22, 0.12, dark));

	let farSnow = snowfall_layer(px, t, 3.1, SNOW_FAR_CELL, vec2f(0.65, 1.25), 16.0, 0.50);
	let midSnow = snowfall_layer(px, t, 17.7, SNOW_MID_CELL, vec2f(1.25, 2.8), 30.0, 1.0);
	let nearSnow = snowfall_layer(px, t, 39.3, SNOW_NEAR_CELL, vec2f(3.2, 6.2), 51.0, 1.7);
	let snow = (farSnow * 0.38 + midSnow * 0.70 + nearSnow * 0.40) * clamp(params.climate.w, 0.0, 1.0);
	acc = over(acc, select(SNOW_SCATTER, ICE_WHITE, dark), snow.x * 0.72);
	acc = over(acc, ICE_WHITE, snow.y * select(0.56, 0.22, dark));

	let sideSeed = select(13.7, 41.3, px.x > size.x * 0.5);
	let side = frost_edge(vec2f(edgeX, px.y), sideSeed, FROST_REACH);
	let sill = frost_edge(vec2f(size.y - px.y, px.x), 71.9, FROST_REACH * 0.65);
	let frost = frost_merge(frost_merge(side, sill), composer_frost(px));
	let facet = 0.58 + 0.42 * vnoise(px * 0.47);
	acc = over(acc, shade, frost.body * select(0.38, 0.12, dark));
	acc = over(acc, ICE_WHITE, frost.body * select(0.16, 0.22, dark));
	acc = over(acc, ICE_WHITE, frost.crystal * facet * select(0.60, 0.65, dark));
	let ridge = snow_ridge(px, size);
	acc = over(acc, select(vec3f(0.80, 0.85, 0.86), vec3f(0.67, 0.74, 0.78), dark), ridge.x * 0.58);
	acc = over(acc, ICE_WHITE, ridge.y * 0.34);
	return acc;
}

// ---------------------------------------------------------------- 星夜流萤

// 星固定在远景，亮度只有轻微闪烁；两个不共周期的随机格打散位置与亮度。
fn night_stars(px: vec2f, t: f32, seed: f32, cell: vec2f, density: f32, scale: f32) -> vec3f {
	let id = floor(px / cell);
	let h = hash22(id + vec2f(seed, seed * 7.3));
	let variation = hash21(id + vec2f(31.1, seed));
	if (h.x > density) { return vec3f(0.0); }
	let center = (id + 0.17 + h * 0.66) * cell;
	let d = length(px - center);
	let radius = (0.38 + variation * 0.46) * scale;
	if (d > radius * 4.0) { return vec3f(0.0); }
	let twinkle = 0.84 + sin(t * (0.27 + h.y * 0.23) + variation * TAU) * sin(t * 0.17 + h.x * 19.0) * 0.16;
	let core = exp(-d * d / (radius * radius)) * mix(0.18, 0.78, variation * variation) * twinkle;
	let halo = exp(-d * d / (radius * radius * 5.5)) * pow(variation, 5.0) * 0.045;
	return vec3f(core, halo, h.y);
}

// 草丛只有页脚两角。渐细的草叶随同一阵微风偏转，不进入输入文字区。
fn night_grass(px: vec2f, size: vec2f, t: f32) -> f32 {
	let y = size.y - px.y;
	if (y > 62.0) { return 0.0; }
	let edge = min(px.x, size.x - px.x);
	let margin = 1.0 - smoothstep(35.0, min(230.0, size.x * 0.28), edge);
	if (margin < 0.001) { return 0.0; }
	let id = floor(px.x / 9.0);
	var grass = 0.0;
	for (var k = -2; k <= 2; k = k + 1) {
		let key = id + f32(k);
		let h = hash22(vec2f(key, 29.7));
		let height = 12.0 + h.y * h.y * 45.0;
		let u = clamp(y / height, 0.0, 1.0);
		let lean = (h.x - 0.5) * 18.0 + sin(t * 0.19 + h.y * 6.0) * 1.6;
		let x = (key + h.y) * 9.0 + lean * u * u;
		let width = (0.34 + h.x * 0.6) * (1.0 - u) + 0.05;
		let blade = (1.0 - smoothstep(width, width + 0.65, abs(px.x - x))) * (1.0 - smoothstep(height - 1.0, height + 1.0, y));
		grass = max(grass, blade);
	}
	return grass * margin;
}

fn summer_weather(px: vec2f, size: vec2f, t: f32, dark: bool) -> Acc {
	var acc = Acc(vec3f(0.0), 0.0);
	let ew = edge_wash(px, size);
	let sky = 1.0 - smoothstep(size.y * 0.48, size.y * 0.94, px.y);
	let vapor = smoothstep(0.32, 0.80, fbm(px * vec2f(0.004, 0.007) + vec2f(17.3, 3.7)));
	acc = over(acc, select(vec3f(0.49, 0.60, 0.67), NIGHT_MIST, dark), ew * sky * vapor * select(0.035, 0.15, dark));
	let farStars = night_stars(px, t, 7.3, vec2f(39.0, 53.0), 0.56, 0.92);
	let brightStars = night_stars(px, t, 31.7, vec2f(91.0, 113.0), 0.28, 1.24);
	let starCold = select(vec3f(0.33, 0.44, 0.53), vec3f(0.76, 0.84, 0.92), dark);
	let starWarm = select(vec3f(0.48, 0.50, 0.49), vec3f(0.94, 0.89, 0.74), dark);
	acc = over(acc, mix(starCold, starWarm, farStars.z * 0.52), farStars.x * sky * 1.35);
	acc = over(acc, mix(starCold, starWarm, brightStars.z), (brightStars.x + brightStars.y) * sky * 1.25);

	// 不同个体独立的短暂发光与暗期；整个发光周期一直沿同一条轨迹飞行。
	for (var i = 0; i < 18; i = i + 1) {
		let fi = f32(i);
		let h = hash22(vec2f(fi, 13.1));
		let h2 = hash22(vec2f(fi, 47.7));
		let depth = h.y;
		let edge = 12.0 + h.x * min(222.0, size.x * 0.22);
		let wander = sin(t * (0.13 + h2.y * 0.08) + h.y * TAU) * (10.0 + depth * 16.0)
			+ sin(t * 0.41 + h2.x * TAU) * 3.0;
		let center = vec2f(select(edge + wander, size.x - edge - wander, h2.x > 0.5),
			size.y * (0.28 + h2.y * 0.58) + sin(t * 0.18 + h.x * TAU) * 18.0 + cos(t * 0.37 + fi) * 4.0);
		let radius = mix(0.70, 1.80, depth * depth);
		let p = px - center;
		if (max(abs(p.x), abs(p.y)) > radius * 8.0) { continue; }
		let phase = fract(t / (4.1 + h.x * 3.8) + h2.y);
		let flash = smoothstep(0.0, 0.095, phase) * (1.0 - smoothstep(0.17, 0.36, phase));
		let light = 0.015 + flash * 0.985;
		let d2 = dot(p, p);
		let halo = exp(-d2 / (radius * radius * 14.0)) * light;
		let inner = exp(-d2 / (radius * radius * 3.4)) * light;
		let angle = 0.12 * sin(t * 0.38 + fi) + (h2.x - 0.5) * 0.7;
		let q = rot2(-angle) * p;
		let abdomen = 1.0 - smoothstep(0.35, 1.08, length(q / vec2f(radius * 0.58, radius)));
		let head = 1.0 - smoothstep(0.1, radius * 0.68, length(q + vec2f(0.0, radius * 1.35)));
		let wingL = exp(-dot((q + vec2f(radius * 0.95, radius * 0.50)) / vec2f(radius * 0.65, radius), (q + vec2f(radius * 0.95, radius * 0.50)) / vec2f(radius * 0.65, radius)) * 3.0);
		let wingR = exp(-dot((q - vec2f(radius * 0.95, -radius * 0.50)) / vec2f(radius * 0.65, radius), (q - vec2f(radius * 0.95, -radius * 0.50)) / vec2f(radius * 0.65, radius)) * 3.0);
		acc = over(acc, FIREFLY_AMBER, halo * select(0.10, 0.18, dark));
		acc = over(acc, vec3f(0.83, 0.90, 0.54), inner * 0.24);
		acc = over(acc, select(vec3f(0.31, 0.39, 0.28), vec3f(0.13, 0.19, 0.12), dark), (head * 0.30 + (wingL + wingR) * 0.15) * light);
		acc = over(acc, vec3f(1.0, 0.91, 0.53), abdomen * light * 0.90);
	}
	let grass = night_grass(px, size, t);
	acc = over(acc, select(vec3f(0.29, 0.42, 0.33), vec3f(0.028, 0.12, 0.077), dark), grass * select(0.17, 0.48, dark));
	return acc;
}

// ---------------------------------------------------------------- 主函数

@fragment
fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
	let size = max(params.viewport.xy, vec2f(1.0, 1.0));
	let px = uv * size;
	let t = params.viewport.w;
	let season = i32(round(clamp(params.climate.x, 0.0, 3.0)));
	let intensity = clamp(params.climate.y, 0.0, 1.0);
	let isDark = params.motion.z > 0.5;
	let mask = conversation_mask(px, size) * composer_text_mask(px);
	if (mask < 0.002) { return vec4f(0.0); }

	var acc = Acc(vec3f(0.0), 0.0);
	if (season == 0) {
		acc = spring_weather(px, size, t, isDark);
	} else if (season == 1) {
		acc = summer_weather(px, size, t, isDark);
	} else if (season == 2) {
		acc = autumn_weather(px, size, t, isDark);
	} else {
		acc = winter_weather(px, size, t, isDark);
	}
	let a = clamp(acc.a * mask * intensity, 0.0, 0.86);
	return vec4f(acc.c * (a / max(acc.a, 1e-5)), a);
}
