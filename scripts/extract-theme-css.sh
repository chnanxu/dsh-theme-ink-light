#!/bin/sh
# 把宿主主题包里的两份 CSS 从 app.asar 里取到本地，供令牌校验读取。
# 普通 node/bun 读不了 asar，只有 Electron 的 fs 打过补丁，所以必须用它来跑。
set -eu

: "${DSH_INSTALL_DIR:?需要 DSH_INSTALL_DIR（指向 .../@deepseek-ai/dsh）}"
: "${DSH_NODE_EXECUTABLE:?需要 DSH_NODE_EXECUTABLE（指向 DeepSeek Harness 可执行文件）}"

out="${1:-.cache/theme-css}"
mkdir -p "$out"

ELECTRON_RUN_AS_NODE=1 "$DSH_NODE_EXECUTABLE" -e "
const fs = require('node:fs');
const path = require('node:path');
const src = path.join(process.argv[1], '..', 'dsh-client-ui-theme', 'src', 'styles');
const dst = process.argv[2];
for (const file of ['design-platform.css', 'gradient-shadow-text.css']) {
  fs.writeFileSync(path.join(dst, file), fs.readFileSync(path.join(src, file)));
}
" "$DSH_INSTALL_DIR" "$out" 2>/dev/null

echo "已导出到 $out"
