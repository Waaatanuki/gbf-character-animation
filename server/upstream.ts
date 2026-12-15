export const defaultGameHomeUrl = 'https://game.granbluefantasy.jp/'
export const defaultAssetBaseUrl = 'https://prd-game-a-granbluefantasy.akamaized.net/assets'
export const defaultImageBaseUrl = `${defaultAssetBaseUrl}/img/sp/cjs`

function isRetryableError(error: unknown) {
  if (!(error instanceof Error)) return false
  const { code, cause } = error as Error & { code?: string; cause?: { code?: string } }
  return [error.name, error.message, code, cause?.code].some(
    value => typeof value === 'string' && /timeout|terminated|aborted|econnreset|und_err/i.test(value),
  )
}

// 请求与读取响应体共用重试次数，避免多层重试放大请求量。
export async function withRetry<T>(request: () => Promise<T>, delayMs = 0) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await request()
    } catch (error) {
      if (attempt >= 3 || !isRetryableError(error)) throw error
      if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs))
    }
  }
}

export async function fetchGameVersion(options: { url?: string; init?: RequestInit; delayMs?: number } = {}) {
  const { url = defaultGameHomeUrl, init, delayMs } = options
  const homepage = await withRetry(async () => {
    const response = await fetch(url, init)
    if (!response.ok) {
      await response.body?.cancel()
      throw new Error(`请求失败: ${response.status} ${response.statusText}`)
    }
    return response.text()
  }, delayMs)
  return homepage.match(/"version"\s*:\s*"(\d+)"/)?.[1]
}
