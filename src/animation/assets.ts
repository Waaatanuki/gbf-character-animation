import type { AssetGroups, Manifest } from '../../types/manifest'
import type { ResourceKind } from './motions'
import { hasAssetScript, loadAssetScript, loadImage, type AnimationRuntime } from './runtime'

export type JobGender = 0 | 1
export const defaultVersion = '1796353100'
let manifest: Promise<Manifest> | undefined

const proxyBase = import.meta.env.DEV
  ? ''
  : ((import.meta.env.VITE_GBF_PROXY_BASE as string | undefined)?.trim().replace(/\/$/, '') ?? '')

function scriptUrl(scriptId: string, version: string) {
  return `${proxyBase}/js/cjs/${scriptId}.js?version=${version}`
}

function variantOf(scriptId: string) {
  return scriptId.match(/^[a-z]+_\d+_(\d+)/i)?.[1]
}

async function fetchManifest(): Promise<Manifest> {
  const url = `${import.meta.env.BASE_URL}data.json?v=${__RESOURCE_META__.hash}`
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error('资源索引加载失败')
  return response.json()
}

export async function loadEntry(id: string, signal: AbortSignal, gender: JobGender) {
  if (!/^\d+$/.test(id)) throw new Error('请输入纯数字的角色、皮肤、主角职业或敌人 ID')
  // 多次切换角色共用索引，单次加载取消不影响其他调用。
  manifest ??= fetchManifest().catch(error => {
    manifest = undefined
    throw error
  })
  const data = await manifest
  signal.throwIfAborted()
  const categories: ResourceKind[] = ['job', 'enemies', 'skins', 'characters']
  const kind = categories.find(category => data[category][id])
  if (!kind) throw new Error(`未找到 ID ${id} 的资源索引`)
  if (kind === 'job') {
    const job = data.job[id]
    return { id, kind, entry: job[gender === 0 ? 'male' : 'female'], shared: job.shared }
  }
  return { id, kind, entry: data[kind][id] }
}

async function loadVersion(signal: AbortSignal) {
  try {
    const response = await fetch(`${proxyBase}/version`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    })
    if (response.ok) {
      const { version } = (await response.json()) as { version?: string }
      if (version && /^\d+$/.test(version)) return version
    }
  } catch {
    signal.throwIfAborted()
  }
  return __RESOURCE_META__.version || defaultVersion
}

async function probeScript(url: string, signal: AbortSignal) {
  let response: Response
  try {
    response = await fetch(url, { method: 'HEAD', signal })
    if (response.status === 405 || response.status === 501) {
      response = await fetch(url, { signal })
      await response.body?.cancel()
    }
  } catch {
    if (signal.reason?.name === 'TimeoutError') throw new Error('资源代理请求超时，请检查网络或稍后重试')
    signal.throwIfAborted()
    throw new Error(`无法连接资源代理 ${proxyBase || location.origin}，请检查网络、代理部署和跨域配置`)
  }
  if (response.headers.get('content-type')?.includes('text/html') && !response.headers.has('x-proxy-upstream'))
    throw new Error(`资源代理返回了网页（HTTP ${response.status}），请检查代理地址和路由配置`)
  if (response.status === 404 || response.status === 410) return false
  if (!response.ok) throw new Error(`资源代理请求失败（HTTP ${response.status}），请检查代理或上游服务`)
  return true
}

async function selectScript(groups: AssetGroups, version: string, signal: AbortSignal, variant?: string) {
  const ids = Object.keys(groups)
  if (ids.length <= 1) return ids[0]
  function priority(id: string) {
    if (!variant || id.endsWith(`_${variant}`)) return 0
    return variantOf(id) === variant ? 1 : 2
  }
  ids.sort((a, b) => priority(a) - priority(b))
  const cached = ids.find(id => hasAssetScript(id, scriptUrl(id, version)))
  if (cached) return cached

  const deadline = AbortSignal.timeout(15000)
  let failure: Error | undefined
  for (const id of ids) {
    signal.throwIfAborted()
    try {
      const probe = AbortSignal.any([signal, deadline, AbortSignal.timeout(5000)])
      if (await probeScript(scriptUrl(id, version), probe)) return id
    } catch (error) {
      signal.throwIfAborted()
      if (deadline.aborted || !(error instanceof Error)) throw error
      failure = error
    }
  }
  if (failure) throw failure
}

export async function loadCharacter(
  runtime: AnimationRuntime,
  resource: Awaited<ReturnType<typeof loadEntry>>,
  signal: AbortSignal,
  versionOverride?: string,
) {
  const { id, entry, kind, shared } = resource
  if (versionOverride && !/^\d+$/.test(versionOverride)) throw new Error('版本号只能包含数字')
  const version = versionOverride || (await loadVersion(signal))
  signal.throwIfAborted()
  runtime.Game.version = Number(version) || version

  async function loadGroup(groups: AssetGroups, variant?: string, extra: string[] = []) {
    const scriptId = await selectScript(groups, version, signal, variant)
    signal.throwIfAborted()
    if (!scriptId) return
    const imageIds = groups[scriptId].map(suffix => scriptId + suffix).concat(extra)
    const url = scriptUrl(scriptId, version)
    const [images, ctor] = await Promise.all([
      Promise.all(imageIds.map(key => loadImage(`${proxyBase}/img/cjs/${key}.png`, signal))),
      loadAssetScript(runtime, scriptId, url),
    ]).catch(async error => {
      signal.throwIfAborted()
      // 单候选正常加载仅需 GET，失败时再区分代理故障和资源缺失。
      if (
        Object.keys(groups).length === 1 &&
        !(await probeScript(url, AbortSignal.any([signal, AbortSignal.timeout(5000)])))
      )
        throw new Error(`未找到 ID ${id} 在版本 ${version} 下的动作脚本 ${scriptId}`)
      throw error
    })
    signal.throwIfAborted()
    imageIds.forEach((key, i) => {
      runtime.images[key] = images[i]
    })
    signal.addEventListener(
      'abort',
      () => {
        imageIds.forEach((key, i) => {
          if (runtime.images[key] === images[i]) delete runtime.images[key]
        })
      },
      { once: true },
    )
    return { scriptId, ctor }
  }

  const body = await loadGroup(entry.npc, undefined, shared)
  if (!body) throw new Error(`未找到 ID ${id} 在版本 ${version} 下的本体动作资源，请检查版本号和代理配置`)
  const variant = variantOf(body.scriptId)

  // 角色的多个脚本是奥义变体，敌人的每个 esp 脚本则是独立的特殊技特效。
  async function* loadEffects() {
    const enemy = kind === 'enemies'
    const groups = enemy ? Object.entries(entry.special).map(([key, images]) => ({ [key]: images })) : [entry.special]
    const pending = groups.map(group => loadGroup(group, variant).catch(() => undefined))
    for (const request of pending) {
      const special = await request
      if (signal.aborted) return
      if (!special) continue
      const key = special.scriptId
      yield {
        type: 'effect' as const,
        ctor: special.ctor,
        key,
        label: enemy ? `特效 ${key.split('_').at(-1)}` : '奥义动画',
        hideCharacter: !enemy && !/^(?:nsp|sp)_\d+_\d+$/i.test(key),
      }
    }
  }
  return { ...body, version, loadEffects, kind }
}
