# GBF Character Animation

基于 Vue 3、TypeScript 和 Vite+ 的 GBF 角色、皮肤与敌人动作预览和 GIF 导出工具。

[在线预览](https://gbf-character-animation.watanukipublic.workers.dev/)

## 开发

推荐使用 `.nvmrc` 指定的 Node.js 版本。项目使用 pnpm 12.11.2，Vite+ 随项目安装，无需全局安装 `vp`。本地开发、检查和构建均无需登录 Cloudflare。

```bash
nvm use # 已安装对应版本的 nvm 用户执行
pnpm install --frozen-lockfile
pnpm dev
```

仓库已经包含资源索引。只有更新索引时才需要执行 `pnpm fetch:resource`。

| 命令           | 用途                                                   |
| -------------- | ------------------------------------------------------ |
| `pnpm dev`     | 启动 Vite+ 开发服务器和本地 Worker                     |
| `pnpm check`   | 生成 Worker 类型，运行 `vp check` 和 `vue-tsc --build` |
| `pnpm lint`    | 运行 Oxlint 和 TypeScript 检查                         |
| `pnpm fmt`     | 用 Oxfmt 格式化源码                                    |
| `pnpm build`   | 构建生产文件到 `.cloudflare/output/`                   |
| `pnpm preview` | 在本地预览构建后的静态页面和 Worker                    |

## 代码结构

- `src/components/` 负责舞台、导出面板和主题选择器。
- `src/animation/` 管理资源解析、CreateJS 加载、播放和舞台销毁。
- `src/gif/` 负责画质配置、帧采集、裁剪和编码。点击导出后才加载编码器。
- `server/index.ts` 处理版本、脚本和贴图请求。开发、预览和生产环境共用该入口。
- `script/fetchResource.ts` 负责更新索引，与 Worker 复用 `server/upstream.ts`。`script/resource/` 负责精简和校验索引。
- `vite.config.ts` 集中配置开发服务器、Vue、UnoCSS、代码检查与格式化。Vite+、Vite 和 Vitest 的匹配版本在 `pnpm-workspace.yaml` 中维护。

## 运行时资源

静态页面和资源代理由同一个 Cloudflare Worker 提供。浏览器使用根路径请求资源，无需指定代理域名或部署子路径。

- 运行时索引使用 `public/data.json`。
- CreateJS 运行时位于 `public/js/runtime/createjs.js`。
- `/js/cjs/*` 和 `/img/cjs/*` 由 Worker 从 GBF CDN 按需加载。静态文件由 Workers Static Assets 提供。

## 资源加载规则

- 页面输入的是角色、皮肤、主角职业或敌人的基础 ID，例如 `3040638000`、`3710191000`、`100001`、`1200011`。
- 主角皮肤也使用职业索引。首次打开页面时默认加载主角皮肤 `310901` 的男主角。可在「选择动作」旁切换男女主角，切换时会重新加载对应的本体和奥义，导出的文件名带有 `male` 或 `female`。
- 从当前脚本的时间轴标签和对应子片段动态识别动作，忽略隐藏指令 `hide`。常用动作优先展示，其余收在「更多动作」。未识别的动作直接显示原始标签，鼠标悬停可查看按钮对应的标签或播放顺序。
- 带叠层图标的动作支持切换播放方式。角色普攻按已有的攻击段连播。同一奥义或特殊技从 `_1`、`_2` 开始的连续分段可连播或单独播放，未带序号的本体动作独立保留。GIF 按当前选择导出。部分脚本中的分段只有静态姿势或相同画面。
- 独立奥义加载失败时，若存在本体奥义 A，自动将其移到常用动作区。
- 敌人独立显示多组待机、登场、单次普攻、受击、死亡、形态切换和特殊技。每个成功加载的 `esp` 特效单独列出，可独立预览和导出。
- 资源版本号默认为 `1796353100`。可输入其他纯数字版本号并点击「加载资源」，本体和特效脚本都会使用指定版本，跳过 `/version` 请求。清空版本号后优先查询 Worker，失败时依次回退到索引记录的版本和默认版本。加载成功后会显示实际使用的版本。
- 页面的索引请求带有内容哈希，页面内复用已解析的索引。每次发布后刷新即可读取新数据。
- 单个候选脚本直接加载。多个候选优先复用同版本已加载脚本，否则按顺序探测，每个最多等待 5 秒，本体和特效各有 15 秒的探测时限。遇到 HTTP 429 时停止探测并提示稍后重试。
- 脚本和贴图分别通过 `/js/cjs/*`、`/img/cjs/*` 加载。页面按最近使用顺序保留最多 32 张图片，总计不超过 8,388,608 像素。
- 本体动作先进入就绪状态，特效资源异步补齐；特效缺失时不会阻塞角色本体动作。

## 动作预览

角色、皮肤、主角职业、敌人和奥义动画均默认按 100% 显示。使用预览区右下角的加减按钮调整缩放，点击百分比恢复 100%。左下角可切换深色、灰色或白色背景。支持全屏的浏览器可通过右上角按钮全屏预览。

缩放和背景仅影响预览，导出的 GIF 仍按原画布采集并保留透明背景。

## GIF 导出

选择动作和画质后点击导出。录制时显示已采集的帧数，编码时显示完成百分比。两个阶段都可以取消，切换资源也会终止当前导出。

编码在浏览器的 Web Worker 中完成。帧数据逐帧压缩暂存，按所有帧的可见区域统一裁剪，并使用抽样生成的全局调色板。压缩帧总量上限为 128 MiB，最多允许 16 帧等待压缩。超限时请降低画质重试。录制期间请保持页面可见，连续 8 秒没有收到动画帧会停止导出。

## 资源索引同步

执行 `pnpm fetch:resource` 从 [GBFAL](https://github.com/MizaGBF/GBFAL/blob/main/json/data.json) 读取最新数据。脚本只生成本地动画索引和元数据，不下载游戏素材。

- `public/data.json` 保留角色、皮肤、敌人和主角职业四类，按本体 `npc` 和奥义 `special` 分组。脚本名作为键，值是去重后的图片后缀列表。例如 `{"vss_sw_0_01":["_a","_b"]}` 对应两张贴图，空字符串表示图片与脚本同名。主角另分 `male`、`female` 和共用图片 `shared`。
- `public/data.meta.json` 记录来源、上游 Git Blob SHA、索引 SHA-256、更新时间、各分类条数和最近一次更新时可用的游戏版本。首次获取版本失败时为 `null`。构建时将元数据嵌入页面，避免额外请求。
- 缺少分类、字段格式异常、单类条数比上次减少超过 10% 或默认角色任一性别的本体贴图不完整时，脚本停止更新。先核查上游格式和变更原因，再调整字段映射或校验规则。
- 索引未变化时两个文件均保持原样。校验通过且有变化时，先写临时文件再替换。手动更新时请将两个文件一起提交。

[同步工作流](.github/workflows/sync-resource.yml) 每天北京时间 04:00 计划运行，也可在 Actions 中选择 `Sync GBFAL resources` 并在 `main` 手动触发。同步作业需要有权向 `main` 推送。只有索引变化才会自动提交，后续构建由 Cloudflare 的 GitHub 集成触发。

## Workers Builds 自动部署

推送到 `main` 后，Cloudflare Workers Builds 自动检查、构建并发布到 `gbf-character-animation`。部署凭据由 Cloudflare 管理，其他分支不启用预览部署。可在 Cloudflare 后台的 **Settings → Build** 中查看以下配置。

| 配置项   | 值                                   |
| -------- | ------------------------------------ |
| 仓库     | `Waaatanuki/gbf-character-animation` |
| 生产分支 | `main`                               |
| 根目录   | `/`                                  |
| 构建命令 | `pnpm check && pnpm build`           |
| 部署命令 | `pnpm exec cf deploy --prebuilt`     |

`pnpm check` 使用 `cf workers types` 生成 Worker 类型。`pnpm build` 使用 `@cloudflare/vite-plugin` 2.x 和 Vite+ 构建静态页面与 Worker。生成的 `.cloudflare/types/` 和 `.cloudflare/output/` 无需提交。

正式环境使用根目录的 `cloudflare.config.ts`。默认版本接口缓存 5 分钟，带版本号的脚本缓存 30 天，图片缓存 1 天。资源 404 缓存 60 秒，429 和 5xx 不缓存。

代理仅供同源页面使用。Cloudflare 原生限流按访问者 IP 和接口类型分别计数，同类的 GET 和 HEAD 请求共用额度。每 60 秒允许查询版本 20 次、请求脚本 120 次、请求贴图 300 次。静态文件不受这些规则影响。超限返回 HTTP 429，建议等待 60 秒再试。共享公网 IP 的用户共用额度，各 Cloudflare 节点独立近似计数。限流发生在 Worker 内，已被拦截的请求仍计入调用量。

本地调试可以将 `.dev.vars.example` 复制为 `.dev.vars` 覆盖配置。可通过 `GAME_HOME_URL`、`ASSET_BASE_URL`、`IMAGE_BASE_URL` 指定上游地址。没有本地配置时也能直接开发。

```bash
pnpm build
pnpm preview
```
