# GBF Character Animation

基于 Vue 3、TypeScript 和 Vite+ 的 GBF 角色、皮肤与敌人动作预览和 GIF 导出工具。

## 开发

推荐 Node.js 22.18 以上的 22.x 或 24.11 以上的 24.x。项目使用 pnpm 12.11.2，Vite+ 随项目安装，无需全局安装 `vp`。

```bash
pnpm install --frozen-lockfile
pnpm dev
```

仓库已经包含资源索引。只有更新索引时才需要执行 `pnpm fetch:resource`。

| 命令           | 用途                                                                |
| -------------- | ------------------------------------------------------------------- |
| `pnpm dev`     | 启动 Vite+ 开发服务器和本地代理                                     |
| `pnpm check`   | 运行 `vp check` 和 `vue-tsc --build`，检查格式、代码和 Vue 模板类型 |
| `pnpm lint`    | 运行 Oxlint 和 TypeScript 检查                                      |
| `pnpm fmt`     | 用 Oxfmt 格式化源码                                                 |
| `pnpm build`   | 构建生产文件到 `dist/`                                              |
| `pnpm preview` | 在本地预览生产构建，使用构建时配置的代理                            |

## 代码结构

- `src/components/` 负责舞台、导出面板和主题选择器。
- `src/animation/` 管理资源解析、CreateJS 加载、播放和舞台销毁。
- `src/gif/` 负责画质配置、帧采集、裁剪和编码。点击导出后才加载编码器。
- `script/` 包含本地开发代理和索引更新脚本。它们与 Worker 复用 `worker/src/upstream.ts` 中的版本解析和请求重试逻辑。
- `vite.config.ts` 集中配置开发服务器、Vue、UnoCSS、代码检查与格式化。Vite+、Vite 和 Vitest 的匹配版本在 `pnpm-workspace.yaml` 中维护。

## 运行时资源

角色脚本与图片在生产环境通过 Cloudflare Worker 代理按需加载；本地开发时由 Vite dev server 的 Node 中间件直接代理上游资源。

- 运行时索引使用 `public/data.json`。
- [主角皮肤 310901 的资源清单](resource/310901.json) 保存了 GBFAL 的 14 个职业字段、关联编号和两个性别的本体动作名称，供查阅。清单不含游戏图片或脚本，也不参与运行时加载。
- CreateJS 运行时位于 `public/js/runtime/createjs.js`。
- 前端可通过 `VITE_GBF_PROXY_BASE` 指向独立 Worker 域名；本地开发时会强制走当前 Vite 源站的同源 Node 代理，不依赖这个变量。

## 资源加载规则

- 页面输入的是角色、皮肤、主角职业或敌人的基础 ID，例如 `3040638000`、`3710191000`、`100001`、`1200011`。
- 主角皮肤也使用职业索引。首次打开页面时默认加载主角皮肤 `310901` 的男主角。可在「选择动作」旁切换男女主角，切换时会重新加载对应的本体和奥义，导出的文件名带有 `male` 或 `female`。
- 主角可用的动作取决于脚本，部分职业支持登场、召唤和受击。独立奥义特效缺失或加载失败时，若本体提供奥义动作，则显示「奥义动作」。
- 资源版本号默认为 `1796353100`。可输入其他纯数字版本号并点击「加载资源」，本体和特效脚本都会使用指定版本，跳过 `/version` 请求。清空版本号后再次加载即可自动获取。
- 页面会复用已解析的 `public/data.json`。更新索引后刷新页面即可读取新数据。
- 脚本优先用 `HEAD` 探测。每个候选最多等待 5 秒，本体和特效各有 15 秒的探测时限。已加载的同版本脚本可直接复用。
- 实际加载时会按 `public/data.json` 中的图片 ID 归并出脚本组，再通过 `/js/cjs/*`、`/img/cjs/*` 接口拉取远程资源，并从 `js/runtime` 加载 CreateJS 运行时。本地开发下这些接口由 Vite 的 Node 进程处理，生产环境再由 Worker 提供。
- 本体动作先进入就绪状态，特效资源异步补齐；特效缺失时不会阻塞角色本体动作。

## 动作预览

角色、皮肤、主角职业、敌人和奥义动画均默认按 100% 显示。使用预览区右下角的加减按钮调整缩放，点击百分比恢复 100%。左下角可切换深色、灰色或白色背景。支持全屏的浏览器可通过右上角按钮全屏预览。

缩放和背景仅影响预览，导出的 GIF 仍按原画布采集并保留透明背景。

## GIF 导出

选择动作和画质后点击导出。录制时显示已采集的帧数，编码时显示完成百分比。两个阶段都可以取消，切换资源也会终止当前导出。

编码在浏览器的 Web Worker 中完成。帧数据逐帧压缩暂存，按所有帧的可见区域统一裁剪，并使用抽样生成的全局调色板。压缩帧总量上限为 128 MiB，最多允许 16 帧等待压缩。超限时请降低画质重试。录制期间请保持页面可见，连续 8 秒没有收到动画帧会停止导出。

## 按 JSON 清单下载资源

`pnpm download:resource` 接受一个本地 JSON 文件的相对或绝对路径。请使用可信清单，下载有权保存的资源。脚本只读取顶层 `urls` 对象或数组内的 HTTP 和 HTTPS 网址，忽略 `source.url` 等元数据。

例如，启动 `pnpm dev` 后，可用下面的 `resource/example.json` 下载本地项目图标和索引。

```json
{
  "urls": {
    "images": ["http://localhost:5173/favicon.svg"],
    "data": { "index": "http://localhost:5173/data.json" }
  }
}
```

```bash
pnpm download:resource resource/example.json --dry-run
pnpm download:resource resource/example.json
pnpm download:resource "/absolute/path/example.json" --dir resource/downloads/custom
```

- `--dry-run` 只列出资源数量和目标路径，不发起网络请求，也不写入文件。
- 默认目录为 `resource/downloads/<清单文件名去掉扩展名>/`，可用 `--dir` 替换。目录内按主机和网址路径分层保存，查询参数以短哈希区分。
- 脚本去重后最多同时下载 4 个文件，跳过已有文件。单个文件超时（60 秒）、内容为空或下载失败时，脚本会清理临时文件并继续处理其余资源。结束时汇总结果，有失败则返回非零退出码。再次执行同一命令可补下载缺失文件。

## 资源索引脚本

- `script/fetchResource.ts` 会从 `https://raw.githubusercontent.com/MizaGBF/GBFAL/refs/heads/main/json/data.json` 拉取远端索引。
- 脚本会保留动画相关的 `characters`、`skins`、`enemies` 和 `job`，并统一裁剪为 `npc` / `special` 两类资源后写入 `public/data.json`。
- 索引写入后，脚本会尝试从 `https://game.granbluefantasy.jp/` 提取当前资源版本号。获取失败只输出警告，不影响索引更新。
- 该脚本负责生成 `public/data.json`，不会下载本地角色脚本与图片。
- 执行命令：`pnpm fetch:resource`

## Cloudflare Worker 代理

- 仓库内附带了一套可独立部署的 Cloudflare Worker 代理，目录在 [worker/README.md](worker/README.md)。
- 它提供 `version`、`js/cjs`、`img/cjs` 三类只读代理接口，用来解决浏览器直接请求 GBF 资源时的跨域问题。
- 部署与调试命令都在该目录自己的 `package.json` 中，不会污染当前 Vite 应用依赖。

## 环境变量

```bash
VITE_GBF_PROXY_BASE=http://127.0.0.1:8787
```

- 本地开发时不需要再启动 `wrangler dev`；Vite 会在当前源站下直接代理这些接口。
- 如果线上把 Worker 绑到了和页面同源的路由，这个变量可以留空。

## GitHub Pages

- 仓库内置了 [deploy-pages.yml](.github/workflows/deploy-pages.yml)，每次 push 到 `main` 都会自动构建并发布到 GitHub Pages。
- Workflow 先运行 `pnpm check`，再用以下环境变量构建站点。
  - `VITE_APP_BASE=/gbf-character-animation/`
  - `VITE_GBF_PROXY_BASE=https://gbf-character-animation-proxy.watanukipublic.workers.dev`
- 第一次启用前，去 GitHub 仓库设置里把 Pages Source 切到 `GitHub Actions`。
