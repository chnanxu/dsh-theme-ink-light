/**
 * 着色器构建：.wgsl → 预编译的 ShaderSource 常量。
 *
 * 宿主运行时没有 WGSL 编译器，`effect()` 只接受 `@vgpu/wgsl` 预编译过的
 * ShaderSource（裸字符串会被拒，错误码 VGPU-SHADER-SOURCE-UNPREPARED）。
 * 所以在这里把源码编译成带 reflection 的快照，作为 TS 常量提交进仓库，
 * 运行时不再依赖 `@vgpu/wgsl`（它只在构建期跑）。
 */

import { buildShaderSource, shaderOutPath, writeIfChanged } from "./lib";

const body = await buildShaderSource();
const changed = await writeIfChanged(shaderOutPath, body);

console.log(
  `${changed ? "已更新" : "无变化"} src/client/shaders/composer.generated.ts (${body.length} 字节)`,
);
