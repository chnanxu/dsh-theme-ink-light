import assert from "node:assert/strict";
import { access, mkdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dir, "..");
const manifest = JSON.parse(await readFile(resolve(root, "package.json"), "utf8"));
const local = JSON.parse(await readFile(resolve(root, "plugin/package.json"), "utf8"));
assert(!manifest.private, "根目录发布包不能是 private");
assert.equal(manifest.name, local.name, "本地兼容入口与发布包名称不一致");
assert.equal(manifest.version, local.version, "本地兼容入口与发布包版本不一致");
assert.equal(manifest.dsh.client.platform, "web");

const entries: string[] = [
  manifest.main,
  manifest.dsh.bundle.patch,
  ...Object.values<string>(manifest.exports),
];
for (const file of entries) {
  assert(!file.split("/").includes(".."), `安装入口不能越出包目录：${file}`);
  await access(resolve(root, file));
}

const screenshots: string[] = JSON.parse(await readFile(resolve(root, "screenshots.json"), "utf8"));
assert(screenshots.length >= 1 && screenshots.length <= 8, "市场截图数量应为 1–8");
for (const file of ["assets/icon.png", ...screenshots]) {
  assert(!file.startsWith("/") && !file.split("/").includes(".."), `非法截图路径：${file}`);
  const bytes = await readFile(resolve(root, file));
  assert(
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    `不是 PNG：${file}`,
  );
  assert(bytes.readUInt32BE(16) >= 96 && bytes.readUInt32BE(20) >= 96, `图片尺寸太小：${file}`);
  if (file === "assets/icon.png")
    assert.equal(bytes.readUInt32BE(16), bytes.readUInt32BE(20), "市场图标应为方形");
}

await mkdir(resolve(root, "dist"), { recursive: true });
const packed = Bun.spawn(
  ["npm", "pack", "--json", "--ignore-scripts", "--pack-destination", "dist"],
  {
    cwd: root,
    stdout: "pipe",
    stderr: "inherit",
  },
);
const output = await new Response(packed.stdout).text();
assert.equal(await packed.exited, 0, "npm pack 失败");
const [result] = JSON.parse(output);
const files: string[] = result.files.map((file: { path: string }) => file.path);
for (const required of [
  "package.json",
  "README.md",
  "LICENSE",
  "plugin/client.js",
  "plugin/index.js",
  "plugin/cordis.patch.yml",
  "assets/icon.png",
  "screenshots.json",
  ...screenshots,
]) {
  assert(files.includes(required), `安装包缺少 ${required}`);
}
assert(
  !files.some((file) => /^(?:src|scripts|tools|docs|node_modules|\.cache|design)\//.test(file)),
  "安装包混入开发或历史文件",
);
console.log(`✓ dist/${result.filename}`);
console.log(`  ${files.length} files · ${Math.round(result.size / 1024)} KiB packed`);
