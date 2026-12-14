# Cloudflare Worker 代理方案

这是一套给当前仓库配套的只读资源代理 Worker，用来把浏览器原本会被 CORS 拦截的 GBF 角色脚本和图片请求，转成你自己域名下的同源请求。

## 暴露的接口

- `GET /health`
  - 健康检查。
- `GET /version`
  - 请求 `https://game.granbluefantasy.jp/` 并提取当前资源版本号。
  - 返回示例：`{ "version": "1776998104" }`
- `GET /js/cjs/<scriptId>.js?version=<版本号>`
  - 代理角色脚本，例如 `npc_3040638000_01.js`。
- `GET /img/cjs/<imageId>.png`
  - 代理角色图片，例如 `npc_3040638000_01.png`。

## 目录结构

```text
worker/
  package.json
  checkHealth.mjs
  tsconfig.json
  wrangler.jsonc
  .dev.vars.example
  src/
    index.ts
    upstream.ts
```

## 部署前准备

1. 安装依赖

```bash
pnpm --dir worker install --frozen-lockfile
```

2. 登录 Cloudflare

```bash
pnpm --dir worker exec wrangler login
```

3. 准备本地环境变量

```bash
cp worker/.dev.vars.example worker/.dev.vars
```

## 本地调试

```bash
pnpm --dir worker dev
```

默认会启动本地 Worker 调试服务。你可以直接访问：

- `http://127.0.0.1:8787/health`
- `http://127.0.0.1:8787/version`

## 发布部署

直接发布到 `workers.dev`：

```bash
pnpm --dir worker deploy
```

发布后会检查 `/health`，最多尝试三次。可用 `node worker/checkHealth.mjs` 单独检查。检查地址默认使用项目的生产 Worker，可通过环境变量 `VITE_GBF_PROXY_BASE` 覆盖。健康检查只验证代理入口，游戏首页维护期间仍可用指定版本加载动作。

如果要绑自定义域名，先在 Cloudflare Dashboard 里给 Worker 配 route，然后再把 `wrangler.jsonc` 补上 `routes`。

## 可配置环境变量

- `ALLOWED_ORIGINS`
  - 逗号分隔的前端来源白名单。
  - 例如：`https://gbf-animation.example.com,http://localhost:5173`
  - 未设置时默认允许任意来源，适合开发，生产建议显式配置。
- `VERSION_TTL_SECONDS`
  - `/version` 的边缘缓存时间，默认 `300`。
- `SCRIPT_TTL_SECONDS`
  - 带版本号脚本的缓存秒数，默认 `2592000`（30 天）。
- `IMAGE_TTL_SECONDS`
  - 图片的缓存秒数，默认 `86400`（1 天）。
- `GAME_HOME_URL`
  - 可选，覆盖版本号来源首页。
- `ASSET_BASE_URL`
  - 可选，覆盖脚本上游地址前缀。
- `IMAGE_BASE_URL`
  - 可选，覆盖图片上游地址前缀。

脚本和图片的 404 响应缓存 60 秒，5xx 响应不缓存。浏览器和 Cloudflare 使用相同的成功响应缓存时长。

## 前端接入

生产构建通过 `VITE_GBF_PROXY_BASE` 指向独立 Worker 域名。Worker 已绑定同源路由时可以留空。本地开发由 Vite 代理，索引和 CreateJS 运行时由前端直接提供。
