import { setTimeout as delay } from 'node:timers/promises'

const base = process.env.VITE_GBF_PROXY_BASE || 'https://gbf-character-animation-proxy.watanukipublic.workers.dev'
const url = new URL('/health', base)

// 刚发布的 Worker 可能还未在所有边缘节点生效。
for (let attempt = 1; ; attempt++) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000) })
    if (!response.ok || (await response.json()).ok !== true) throw new Error(`HTTP ${response.status}，响应异常`)
    console.log(`资源代理正常 ${url}`)
    break
  } catch (error) {
    if (attempt === 3) throw new Error(`资源代理健康检查失败 ${url}`, { cause: error })
    await delay(3000)
  }
}
