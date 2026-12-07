// 墨光 · 输入框光学层 v1
//
// 一层铺在输入框表面上的光/墨：
//   · 静息时只有极慢的呼吸，像墨在水里慢慢散开；
//   · 聚焦后向指针聚拢，边缘浮起一圈冷光；
//   · 打字时从指针位置散出涟漪，松开键盘后自己衰减；
//   · 全部在归一化坐标里算，不采样任何纹理，不看 DOM 尺寸以外的输入。
//
// 坐标约定：uv 原点左上、v 向下（vgpu 全屏三角的约定）。px = uv * viewport.xy。

struct Params {
	// xy = 表面像素尺寸，z = dpr，w = 秒级时间（未取模）
	viewport: vec4f,
	// x = 聚焦 0..1，y = 活跃 0..1，z = 明暗（0 亮 1 暗），w = 指针是否在表面内 0..1
	motion: vec4f,
	// xy = 指针在表面内的归一化坐标（0..1）
	pointer: vec4f,
	// rgb = 品牌色
	accent: vec4f,
};

@group(0) @binding(0) var<uniform> params: Params;

fn hash21(p: vec2f) -> f32 {
	var q = fract(p * vec2f(123.34, 456.21));
	q = q + dot(q, q + 45.32);
	return fract(q.x * q.y);
}

// 值噪声：比梯度噪声便宜，在这种柔光层里肉眼看不出差别。
fn value_noise(p: vec2f) -> f32 {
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
	var amplitude = 0.5;
	var q = p;
	for (var octave = 0; octave < 3; octave = octave + 1) {
		total = total + value_noise(q) * amplitude;
		q = q * 2.03 + vec2f(11.3, 7.7);
		amplitude = amplitude * 0.5;
	}
	return total;
}

@fragment
fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
	let size = max(params.viewport.xy, vec2f(1.0, 1.0));
	let aspect = size.x / size.y;
	let time = params.viewport.w;

	let focus = clamp(params.motion.x, 0.0, 1.0);
	let energy = clamp(params.motion.y, 0.0, 1.0);
	let darkness = clamp(params.motion.z, 0.0, 1.0);
	let pointer_on = clamp(params.motion.w, 0.0, 1.0);

	// 各向同性坐标：x 轴按纵横比拉长，噪声不会被表面形状压扁。
	let p = vec2f(uv.x * aspect, uv.y);

	// 1 呼吸：域扭曲的慢漂移，是这一层的底色。
	let drift = vec2f(time * 0.041, -time * 0.027);
	let warp = fbm(p * 1.7 + drift);
	let body = fbm(p * 2.6 + vec2f(warp, warp) * 1.4 + drift * 0.6);

	// 2 聚拢：指针处的柔光，聚焦时更亮更紧。
	let pointer = params.pointer.xy * vec2f(aspect, 1.0);
	let delta = p - pointer;
	let halo = exp(-dot(delta, delta) * 6.0) * pointer_on * (0.30 + 0.70 * focus);

	// 3 涟漪：从指针沿径向散开，随能量衰减。
	let radial = length(p - pointer);
	let ripple = (sin(radial * 15.0 - time * 3.4) * 0.5 + 0.5) * energy * 0.16;

	// 4 边缘光：上沿一圈更亮的冷光，让表面浮起来。
	let rim = smoothstep(0.55, 1.0, 1.0 - uv.y) * 0.35 * (0.35 + 0.65 * focus);

	let shape = smoothstep(0.18, 0.92, body) * (0.50 + 0.40 * focus);
	let intensity = clamp(shape + halo * 0.85 + ripple + rim, 0.0, 1.0);

	let accent = params.accent.rgb;
	let tint = mix(vec3f(0.52, 0.62, 0.92), accent, 0.5);

	if (darkness < 0.5) {
		// 亮色：一层极淡的墨，靠 multiply 压深。输出仍按 premultiplied 约定。
		let ink = intensity * 0.22;
		return vec4f(mix(vec3f(1.0), vec3f(0.55, 0.62, 0.78), ink) * ink, ink);
	}

	// 暗色：加法光。premultiplied 输出，alpha 与亮度同源。
	let alpha = intensity * 0.26;
	return vec4f(tint * alpha, alpha);
}
