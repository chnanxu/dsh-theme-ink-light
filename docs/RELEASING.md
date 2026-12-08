# 发布

仓库根目录是正式发布包 `dsh-theme-siji`。包内保留预构建产物，安装时不执行构建或下载 GPU 依赖。

## 安装包

```sh
bun install --frozen-lockfile
bun run package
```

输出 `dist/dsh-theme-siji-0.1.0.tgz`。修改版本时更新根目录和 `plugin/package.json`，再重新打包。包只包含运行入口、profile patch、兼容清单、README、许可证与市场图片。

用独立 profile 验证安装，不在日常 profile 中试包：

```sh
dsh plugin --profile siji-release-check add /absolute/path/to/dist/dsh-theme-siji-0.1.0.tgz
dsh --profile siji-release-check --dump-config
```

根目录已声明 `dsh.bundle`，也可以从 GitHub 安装。npm 发布是可选步骤，需由发布者执行：

```sh
npm publish dist/dsh-theme-siji-0.1.0.tgz --access public
```

如果使用 GitHub Release 安装包，附件使用固定标签与版本化文件名，或为 latest 链接提供固定文件名。避免在 `releases/latest/download/` 后放随版本改变的文件名。

## awesome-dsh-plugin

依据 [贡献指南](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md)，投稿只需在对方仓库新增 `data/plugins/chnanxu__dsh-theme-ink-light.yml`，内容见本目录的 [条目文件](chnanxu__dsh-theme-ink-light.yml)。分类为 `theme`，图标为 GitHub 托管的 PNG。

`screenshots.json` 放在本仓库根目录，按顺序声明封面及四季图片，路径均在仓库内。以后更新图片只需推送本仓库。

投稿前确认远程默认分支已有本次构建、图标与截图，并给仓库添加 `dsh-plugin` topic。npm 上架不影响 GitHub 收录；如果选择 npm，需确认实际版本及 tarball 可下载后再投稿。
