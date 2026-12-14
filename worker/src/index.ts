import { defaultAssetBaseUrl, defaultImageBaseUrl, fetchGameVersion, withRetry } from './upstream'

const notFoundTtl = 60

interface Env {
  ALLOWED_ORIGINS?: string
  VERSION_TTL_SECONDS?: string
  SCRIPT_TTL_SECONDS?: string
  IMAGE_TTL_SECONDS?: string
  GAME_HOME_URL?: string
  ASSET_BASE_URL?: string
  IMAGE_BASE_URL?: string
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const response = await route(request, env)
    const headers = new Headers(response.headers)
    const origin = request.headers.get('Origin')
    const allowed = (env.ALLOWED_ORIGINS ?? '')
      .split(',')
      .map(value => value.trim())
      .filter(Boolean)
    // 先移除上游的跨域声明，确保本地白名单始终生效。
    headers.delete('Access-Control-Allow-Origin')
    if (!allowed.length) headers.set('Access-Control-Allow-Origin', '*')
    else if (origin && allowed.includes(origin)) headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Access-Control-Expose-Headers', 'Content-Length, Content-Type, X-Proxy-Upstream')
    headers.append('Vary', 'Origin')
    return new Response(request.method === 'HEAD' ? null : response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    })
  },
}

async function route(request: Request, env: Env) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Methods': 'GET,HEAD,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
      },
    })
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405 })

  const { pathname, searchParams } = new URL(request.url)
  if (pathname === '/health') return json({ ok: true })
  if (pathname === '/version') return handleVersion(env)

  const script = pathname.match(/^\/js\/cjs\/(\w+\.js)$/i)
  if (script) {
    const version = searchParams.get('version')
    if (!version || !/^\d+$/.test(version)) return json({ error: '缺少合法的 version 查询参数' }, 400)
    const ttl = getPositiveInt(env.SCRIPT_TTL_SECONDS, 2592000)
    const base = env.ASSET_BASE_URL || defaultAssetBaseUrl
    return proxyUpstream(request.method, `${base}/${version}/js/cjs/${script[1]}`, ttl)
  }

  const image = pathname.match(/^\/img\/cjs\/(\w+\.png)$/i)
  if (image) {
    const ttl = getPositiveInt(env.IMAGE_TTL_SECONDS, 86400)
    return proxyUpstream(request.method, `${env.IMAGE_BASE_URL || defaultImageBaseUrl}/${image[1]}`, ttl)
  }

  return json(
    {
      error: 'Not Found',
      routes: [
        'GET /health',
        'GET /version',
        'GET /js/cjs/:scriptId.js?version=<gbfVersion>',
        'GET /img/cjs/:imageId.png',
      ],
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
