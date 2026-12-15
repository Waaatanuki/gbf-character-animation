import { createHash } from 'node:crypto'
import { setTimeout as delay } from 'node:timers/promises'

const base = process.env.SITE_URL || 'https://gbf-character-animation-proxy.watanukipublic.workers.dev'

async function check(path, type) {
  const url = new URL(path, base)
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) })
  if (!response.ok || !response.headers.get('content-type')?.includes(type))
    throw new Error(`${url} 返回异常，HTTP ${response.status}`)
  return response
}

async function checkManifest() {
  const { hash } = await (await check('/data.meta.json', 'application/json')).json()
  if (!/^[a-f0-9]{64}$/.test(hash)) throw new Error('资源索引元数据异常')
  const manifest = await check(`/data.json?v=${hash}`, 'application/json')
  const actual = createHash('sha256')
    .update(new Uint8Array(await manifest.arrayBuffer()))
    .digest('hex')
  if (actual !== hash) throw new Error('资源索引与元数据不匹配')
}

// 检查站点本身，游戏维护期间允许版本接口暂时不可用。
for (let attempt = 1; ; attempt++) {
  try {
    const homepage = await check('/', 'text/html')
    if (!(await homepage.text()).includes('id="app"')) throw new Error('首页缺少应用入口')
    const health = await check('/health', 'application/json')
    if ((await health.json()).ok !== true) throw new Error('健康检查响应异常')
    await checkManifest()
    console.log(`站点、资源索引和代理正常 ${base}`)
    break
  } catch (error) {
    if (attempt === 3) throw new Error(`站点健康检查失败 ${base}`, { cause: error })
    await delay(3000)
  }
}
