import { setTimeout as delay } from 'node:timers/promises'

const base = process.env.SITE_URL || 'https://gbf-character-animation-proxy.watanukipublic.workers.dev'

async function check(path, type) {
  const url = new URL(path, base)
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!response.ok || !response.headers.get('content-type')?.includes(type))
    throw new Error(`${url} 返回异常，HTTP ${response.status}`)
  return response
}

// 发布后同时检查静态首页和动态接口，避免只部署了其中一部分。
for (let attempt = 1; ; attempt++) {
  try {
    const homepage = await check('/', 'text/html')
    if (!(await homepage.text()).includes('id="app"')) throw new Error('首页缺少应用入口')
    const health = await check('/health', 'application/json')
    if ((await health.json()).ok !== true) throw new Error('健康检查响应异常')
    console.log(`站点和资源代理正常 ${base}`)
    break
  } catch (error) {
    if (attempt === 3) throw new Error(`站点健康检查失败 ${base}`, { cause: error })
    await delay(3000)
  }
}
