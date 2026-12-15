import { defaultAssetBaseUrl, defaultImageBaseUrl, fetchGameVersion, withRetry } from './upstream'

const notFoundTtl = 60

interface Env extends Cloudflare.Env {
  GAME_HOME_URL?: string
  ASSET_BASE_URL?: string
  IMAGE_BASE_URL?: string
}

export default {
  async fetch(request, env) {
    const response = await route(request, env)
    response.headers.set('Cross-Origin-Resource-Policy', 'same-origin')
    return request.method === 'HEAD' ? new Response(null, response) : response
  },
} satisfies ExportedHandler<Env>

function rateLimited() {
  return Response.json(
    { error: '请求过于频繁，请在 1 分钟后重试' },
    { status: 429, headers: { 'Retry-After': '60', 'Cache-Control': 'no-store' } },
  )
}

async function route(request: Request, env: Env) {
  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })

  const { pathname, searchParams } = new URL(request.url)
  // 同类资源的 GET 和 HEAD 共用额度，不按文件名或版本拆分。
  const key = request.headers.get('CF-Connecting-IP') || 'local'
  if (pathname === '/version') {
    if (!(await env.VERSION_LIMITER.limit({ key })).success) return rateLimited()
    return handleVersion(env)
  }

  const script = pathname.match(/^\/js\/cjs\/(\w+\.js)$/i)
  if (script) {
    if (!(await env.SCRIPT_LIMITER.limit({ key })).success) return rateLimited()
    const version = searchParams.get('version')
    if (!version || !/^\d+$/.test(version)) return json({ error: '缺少合法的 version 查询参数' }, 400)
    const ttl = getPositiveInt(env.SCRIPT_TTL_SECONDS, 2592000)
    const base = env.ASSET_BASE_URL || defaultAssetBaseUrl
    return proxyUpstream(request.method, `${base}/${version}/js/cjs/${script[1]}`, ttl)
  }

  const image = pathname.match(/^\/img\/cjs\/(\w+\.png)$/i)
  if (image) {
    if (!(await env.IMAGE_LIMITER.limit({ key })).success) return rateLimited()
    const ttl = getPositiveInt(env.IMAGE_TTL_SECONDS, 86400)
    return proxyUpstream(request.method, `${env.IMAGE_BASE_URL || defaultImageBaseUrl}/${image[1]}`, ttl)
  }

  return json(
    {
      error: 'Not Found',
      routes: ['GET /version', 'GET /js/cjs/:scriptId.js?version=<gbfVersion>', 'GET /img/cjs/:imageId.png'],
    },
    404,
  )
}

async function handleVersion(env: Env) {
  const ttl = getPositiveInt(env.VERSION_TTL_SECONDS, 300)
  try {
    const version = await fetchGameVersion({ url: env.GAME_HOME_URL || undefined, init: cacheOptions(ttl) })
    if (!version) return json({ error: '未能从首页提取版本号' }, 502)
    return json({ version }, 200, `public, max-age=${ttl}`)
  } catch (error) {
    return json({ error: '版本请求失败', detail: error instanceof Error ? error.message : String(error) }, 502)
  }
}

async function proxyUpstream(method: string, upstreamUrl: string, ttl: number) {
  try {
    const response = await withRetry(() => fetch(upstreamUrl, { ...cacheOptions(ttl), method }))
    const headers = new Headers(response.headers)
    // 不透传 CDN 的跨域许可。
    for (const name of response.headers.keys()) {
      if (name.toLowerCase().startsWith('access-control-')) headers.delete(name)
    }
    headers.delete('Timing-Allow-Origin')
    const cacheTtl = response.ok ? ttl : response.status === 404 ? notFoundTtl : 0
    headers.set('Cache-Control', cacheTtl ? `public, max-age=${cacheTtl}` : 'no-store')
    headers.set('X-Proxy-Upstream', upstreamUrl)
    headers.delete('set-cookie')
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
  } catch (error) {
    return json(
      { error: '上游请求失败', detail: error instanceof Error ? error.message : String(error), upstreamUrl },
      502,
    )
  }
}

function cacheOptions(ttl: number) {
  return {
    method: 'GET',
    cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': ttl, '404': notFoundTtl, '500-599': -1 } },
  }
}

function getPositiveInt(value: string | undefined, fallback: number) {
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback
}

function json(body: unknown, status = 200, cacheControl = 'no-store') {
  return Response.json(body, { status, headers: { 'Cache-Control': cacheControl } })
}
