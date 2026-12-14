import type { ServerResponse } from 'node:http'
import type { Plugin, ProxyOptions } from 'vite-plus'
import { defaultAssetBaseUrl, defaultImageBaseUrl, fetchGameVersion } from '../worker/src/upstream'

function jsonResponse(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

export function createLocalVersionRoute(): Plugin {
  return {
    name: 'gbf-local-version-route',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const { pathname } = new URL(req.url ?? '/', 'http://127.0.0.1')
        if (pathname !== '/health' && pathname !== '/version') return next()
        if (req.method !== 'GET' && req.method !== 'HEAD')
          return jsonResponse(res, 405, { error: 'Method Not Allowed' })
        if (pathname === '/health') return jsonResponse(res, 200, { ok: true })

        try {
          const version = await fetchGameVersion()
          if (!version) return jsonResponse(res, 502, { error: '未能从首页提取版本号' })
          jsonResponse(res, 200, { version })
        } catch (error) {
          jsonResponse(res, 502, {
            error: '上游请求失败',
            detail: error instanceof Error ? error.message : String(error),
          })
        }
      })
    },
  }
}

export const assetProxy = {
  '/js/cjs': {
    target: defaultAssetBaseUrl,
    changeOrigin: true,
    rewrite(path) {
      const url = new URL(path, 'http://127.0.0.1')
      const version = url.searchParams.get('version')
      if (!version || !/^\d+$/.test(version)) return path

      url.searchParams.delete('version')
      const queryString = url.searchParams.toString()
      return `/${version}${url.pathname}${queryString ? `?${queryString}` : ''}`
    },
  },
  '/img/cjs': {
    target: defaultImageBaseUrl,
    changeOrigin: true,
    rewrite: path => path.replace(/^\/img\/cjs/, ''),
  },
} satisfies Record<string, ProxyOptions>
