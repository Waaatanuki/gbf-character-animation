export class RateLimitError extends Error {
  constructor(response: Response) {
    const seconds = Number(response.headers.get('Retry-After'))
    super(seconds > 0 ? `请求过于频繁，请在 ${seconds} 秒后重试。` : '请求过于频繁，请稍后重试。')
  }
}

export async function requestResource(url: string, signal: AbortSignal, method: 'GET' | 'HEAD' = 'GET') {
  const response = await fetch(url, { method, signal, mode: 'same-origin' }).catch(() => {
    if (signal.reason?.name === 'TimeoutError') throw new Error('资源请求超时，请稍后重试')
    signal.throwIfAborted()
    throw new Error('无法连接资源服务，请检查网络后重试')
  })
  if (response.status === 429) throw new RateLimitError(response)
  return response
}
