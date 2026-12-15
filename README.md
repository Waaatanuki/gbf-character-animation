# GBF Character Animation

基于 Vue 3、TypeScript 和 Vite+ 的 GBF 角色、皮肤与敌人动作预览和 GIF 导出工具。

[在线预览](https://gbf-character-animation-proxy.watanukipublic.workers.dev/)

## 开发

推荐使用 `.nvmrc` 中的 Node.js 24.22.1。项目使用 pnpm 12.11.2，Vite+ 随项目安装，无需全局安装 `vp`。

```bash
nvm use # 已安装对应版本的 nvm 用户执行
pnpm install --frozen-lockfile
pnpm dev
```

仓库已经包含资源索引。只有更新索引时才需要执行 `pnpm fetch:resource`。

| 命令              | 用途                                                                 |
| ----------------- | -------------------------------------------------------------------- |
| `pnpm dev`        | 启动 Vite+ 开发服务器和本地 Worker                                   |
| `pnpm check`      | 生成 Worker 类型，运行 `vp check` 和 `vue-tsc --build`               |
| `pnpm lint`       | 运行 Oxlint 和 TypeScript 检查                                       |
| `pnpm fmt`        | 用 Oxfmt 格式化源码                                                  |
| `pnpm build`      | 构建生产文件到 `.cloudflare/output/`                                 |
| `pnpm preview`    | 在本地预览构建后的静态页面和 Worker                                  |
| `pnpm health`     | 检查线上首页、索引哈希和 `/health`，可用 `SITE_URL` 指定其他站点     |
| `pnpm run deploy` | 本地手动检查、构建、部署和验证，需要先执行 `pnpm exec cf auth login` |

## 代码结构

- `src/components/` 负责舞台、导出面板和主题选择器。
- `src/animation/` 管理资源解析、CreateJS 加载、播放和舞台销毁。
- `src/gif/` 负责画质配置、帧采集、裁剪和编码。点击导出后才加载编码器。
- `server/index.ts` 处理版本、脚本、贴图和健康检查请求。开发、预览和生产环境共用该入口。
- `script/` 包含索引更新、资源下载和站点检查脚本。索引更新与 Worker 复用 `server/upstream.ts`。
- `vite.config.ts` 集中配置开发服务器、Vue、UnoCSS、代码检查与格式化。Vite+、Vite 和 Vitest 的匹配版本在 `pnpm-workspace.yaml` 中维护。

## 运行时资源

静态页面和资源代理由同一个 Cloudflare Worker 提供。浏览器使用根路径请求资源，无需指定代理域名或部署子路径。

- 运行时索引使用 `public/data.json`。
- [主角皮肤 310901 的资源清单](resource/310901.json) 保存了 GBFAL 的 14 个职业字段、关联编号和两个性别的本体动作名称，供查阅。清单不含游戏图片或脚本，也不参与运行时加载。
- CreateJS 运行时位于 `public/js/runtime/createjs.js`。
- `/js/cjs/*` 和 `/img/cjs/*` 由 Worker 从 GBF CDN 按需加载。静态文件由 Workers Static Assets 提供。

## 资源加载规则

- 页面输入的是角色、皮肤、主角职业或敌人的基础 ID，例如 `3040638000`、`3710191000`、`100001`、`1200011`。
- 主角皮肤也使用职业索引。首次打开页面时默认加载主角皮肤 `310901` 的男主角。可在「选择动作」旁切换男女主角，切换时会重新加载对应的本体和奥义，导出的文件名带有 `male` 或 `female`。
- 根据资源类型、脚本时间轴标签和实际动画片段生成可用动作。普通角色和皮肤可显示受击、死亡、技能动作和胜利变体。主角按职业支持登场、召唤和受击。角色普攻只串联存在的攻击段，独立奥义加载失败时优先使用本体的「奥义动作」。
- 敌人独立显示多组待机、登场、单次普攻、受击、死亡、形态切换和特殊技。每个成功加载的 `esp` 特效单独列出，可独立预览和导出。
- 资源版本号默认为 `1796353100`。可输入其他纯数字版本号并点击「加载资源」，本体和特效脚本都会使用指定版本，跳过 `/version` 请求。清空版本号后优先查询 Worker，失败时依次回退到索引记录的版本和默认版本。加载成功后会显示实际使用的版本。
- 页面的索引请求带有内容哈希，页面内复用已解析的索引。每次发布后刷新即可读取新数据。
- 单个候选脚本直接加载，失败时再检查代理。多个候选优先复用同版本已加载脚本，否则按顺序探测，每个最多等待 5 秒，本体和特效各有 15 秒的探测时限。
- 脚本和贴图分别通过 `/js/cjs/*`、`/img/cjs/*` 加载。页面按最近使用顺序保留最多 32 张图片，总计不超过 8,388,608 像素。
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

## 资源索引同步

执行 `pnpm fetch:resource` 从 [GBFAL](https://github.com/MizaGBF/GBFAL/blob/main/json/data.json) 读取最新数据。脚本只生成本地动画索引和元数据，不下载游戏素材。

- `public/data.json` 保留角色、皮肤、敌人和主角职业四类，按本体 `npc` 和奥义 `special` 分组。脚本名作为键，值是去重后的图片后缀列表。例如 `{"vss_sw_0_01":["_a","_b"]}` 对应两张贴图，空字符串表示图片与脚本同名。主角另分 `male`、`female` 和共用图片 `shared`。
- `public/data.meta.json` 记录来源、上游 Git Blob SHA、索引 SHA-256、更新时间、各分类条数和最近一次更新时可用的游戏版本。首次获取版本失败时为 `null`。构建时将元数据嵌入页面，避免额外请求。
- 缺少分类、字段格式异常、单类条数比上次减少超过 10% 或默认角色任一性别的本体贴图不完整时，脚本停止更新。先核查上游格式和变更原因，再调整字段映射或校验规则。
- 索引未变化时两个文件均保持原样。校验通过且有变化时，先写临时文件再替换。手动更新时请将两个文件一起提交。

[同步工作流](.github/workflows/sync-resource.yml) 每天北京时间 04:00 计划运行，也可在 Actions 中选择 `Sync GBFAL resources` 并在 `main` 手动触发。同步作业需要有权向 `main` 推送。只有索引变化才会自动提交，后续构建由 Cloudflare 的 GitHub 集成触发。另一个独立作业每天检查网站首页、核对线上资源索引与元数据的 SHA-256，并访问 `/health`。游戏维护可能导致 `/version` 暂时不可用，因此站点检查不依赖该接口。

## Workers Static Assets 部署

使用 `@cloudflare/vite-plugin` 2.x 和 Vite+ 构建静态页面与 Worker。`pnpm check` 会先运行 `cf workers types`，确保干净环境也能使用 `.cloudflare/types/` 下的类型。部署时 `cf deploy --prebuilt` 直接上传本次构建的 `.cloudflare/output/`。两个目录均由工具生成，无需提交。

推送到 `main` 后，Workers Builds 自动构建并发布到 `gbf-character-animation-proxy`。其他分支不启用预览部署。仓库关联和构建参数可在 Cloudflare 后台的 **Settings → Build** 中查看。

| 配置项   | 值                                   |
| -------- | ------------------------------------ |
| 仓库     | `Waaatanuki/gbf-character-animation` |
| 生产分支 | `main`                               |
| 根目录   | `/`                                  |
| 构建命令 | `pnpm check && pnpm build`           |
| 部署命令 | `pnpm exec cf deploy --prebuilt`     |

正式环境使用根目录的 `cloudflare.config.ts`。默认版本接口缓存 5 分钟，带版本号的脚本缓存 30 天，图片缓存 1 天。资源 404 缓存 60 秒，5xx 不缓存。保留跨域响应头以兼容旧页面。

本地调试可以将 `.dev.vars.example` 复制为 `.dev.vars` 覆盖配置。可通过 `ALLOWED_ORIGINS` 配置允许跨域访问的来源，通过 `GAME_HOME_URL`、`ASSET_BASE_URL`、`IMAGE_BASE_URL` 指定上游地址。没有本地配置时也能直接开发。

```bash
pnpm build
pnpm preview
# 在另一终端按实际预览地址检查
SITE_URL=http://localhost:4173 pnpm health
```
