/**
 * 构建：src/ → plugin/。
 *
 * 客户端半部被宿主当作一个「懒 CJS 工厂」执行：
 *
 *   window.__ModuleLoader__.load({ id, factory: (require) => module.exports })
 *
 * 工厂里的 `require` 只解析平台种子模块与已注册的客户端包，第三方依赖一律
 * 解析不到（`missed the module table`）。所以 scripts/lib.ts 用 bun 把源码打成
 * 单文件 CJS，再把整段包进 factory：`react` 保持 external，由宿主那份实例提供。
 *
 * 产物要提交进仓库——插件是本地软链安装的，装的时候不会跑构建。
 */

import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";

import {
  buildClientSource,
  buildHostSource,
  clientOutPath,
  hostOutPath,
  writeIfChanged,
} from "./lib";

const [client, host] = await Promise.all([buildClientSource(), buildHostSource()]);

await mkdir(dirname(clientOutPath), { recursive: true });
const changed = [
  await writeIfChanged(clientOutPath, client),
  await writeIfChanged(hostOutPath, host),
].filter(Boolean).length;

console.log(changed === 0 ? "产物已是最新" : `已写入 ${changed} 个产物`);
console.log(`  plugin/client.js  ${client.length} bytes`);
console.log(`  plugin/index.js   ${host.length} bytes`);
