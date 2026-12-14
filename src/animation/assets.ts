import type { Manifest, ManifestEntry } from '../../types/manifest'
import { hasAssetScript, loadAssetScript, loadImage, type AnimationRuntime } from './runtime'

interface AssetGroup {
  scriptId: string
  imageIds: string[]
}

export type JobGender = 0 | 1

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

function groupImages(imageIds: string[], variant?: string) {
  const groups = new Map<string, Set<string>>()
  for (const image of imageIds) {
    const id = image.replace(/\.png$/i, '')
    if (!/^\w+$/.test(id)) continue
    const scriptId = id.replace(/_(?:[a-z]|head)$/i, '')
    const group = groups.get(scriptId) ?? new Set<string>()
    group.add(id)
    groups.set(scriptId, group)
  }
  // 优先同版本的基础特效，再尝试该版本的其他变体，最后按索引顺序回退。
  function priority({ scriptId }: AssetGroup) {
    if (!variant) return 0
    if (scriptId.endsWith(`_${variant}`)) return 0
    return variantOf(scriptId) === variant ? 1 : 2
  }
  return Array.from(groups, ([scriptId, ids]) => ({ scriptId, imageIds: [...ids] })).sort(
    (a, b) => priority(a) - priority(b),
  )
}

async function fetchManifest(): Promise<Manifest> {
  const response = await fetch(`${import.meta.env.BASE_URL}data.json`, { signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error('资源索引加载失败')
  return response.json()
}

// 主角本体使用「职业_类型_性别_版本」，奥义使用「sp_编号_性别」。无性别的贴图由本体共用。
function jobAssets(entry: ManifestEntry, gender: JobGender) {
  const npc: string[] = []
  const shared: string[] = []
  for (const image of entry.npc) {
    const match = image.match(/^\w+?_[a-z]+_([01])_\d+/i)
    if (!match) shared.push(image)
    else if (Number(match[1]) === gender) npc.push(image)
  }
  const special = entry.special.filter(image => image.match(/^sp_\d+_([01])(?:_|$)/)?.[1] === String(gender))
  return { npc, special, shared }
}

export async function loadEntry(id: string, signal: AbortSignal) {
  if (!/^\d+$/.test(id)) throw new Error('请输入纯数字的角色、皮肤、主角职业或敌人 ID')
  // 多次切换角色共用索引，单次加载取消不影响其他调用。
  manifest ??= fetchManifest().catch(error => {
    manifest = undefined
    throw error
  })
  const data = await manifest
  signal.throwIfAborted()
  const job = data.job?.[id]
  const entry = job ?? data.enemies?.[id] ?? data.skins?.[id] ?? data.characters?.[id]
  if (!entry) throw new Error(`未找到 ID ${id} 的资源索引`)
  return { id, entry, isJob: !!job }
}

async function requestProxy(url: string, signal: AbortSignal, method: 'HEAD' | 'GET' = 'GET') {
  try {
    return await fetch(url, { method, signal })
  } catch {
    if (signal.reason?.name === 'TimeoutError') throw new Error('资源代理请求超时，请检查网络或稍后重试')
    signal.throwIfAborted()
    throw new Error(`无法连接资源代理 ${proxyBase || location.origin}，请检查网络、代理部署和跨域配置`)
  }
}

async function loadVersion(signal: AbortSignal) {
  const response = await requestProxy(`${proxyBase}/version`, AbortSignal.any([signal, AbortSignal.timeout(8000)]))
  if (response.status === 502 || response.status === 503)
    throw new Error('暂时无法从游戏首页获取版本号，请手动填写资源版本号或稍后重试')
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
    throw new Error('版本接口请求失败，请检查代理地址或同源路由配置')
  const { version } = (await response.json()) as { version?: string }
  if (!version || !/^\d+$/.test(version)) throw new Error('版本接口未返回合法的资源版本号')
  return version
}

async function findAvailableGroup(imageIds: string[], version: string, signal: AbortSignal, variant?: string) {
  const deadline = AbortSignal.timeout(15000)
  let failure: Error | undefined
  for (const group of groupImages(imageIds, variant)) {
    signal.throwIfAborted()
    const url = scriptUrl(group.scriptId, version)
    if (hasAssetScript(group.scriptId, url)) return group
    try {
      const probe = AbortSignal.any([signal, deadline, AbortSignal.timeout(5000)])
      let response = await requestProxy(url, probe, 'HEAD')
      if (response.status === 405 || response.status === 501) {
        response = await requestProxy(url, probe)
        await response.body?.cancel()
      }
      if (response.headers.get('content-type')?.includes('text/html') && !response.headers.has('x-proxy-upstream'))
        throw new Error(`资源代理返回了网页（HTTP ${response.status}），请检查代理地址和路由配置`)
      if (response.ok) return group
      if (response.status !== 404 && response.status !== 410)
        failure = new Error(`资源代理请求失败（HTTP ${response.status}），请检查代理或上游服务`)
    } catch (error) {
      signal.throwIfAborted()
      if (deadline.aborted || !(error instanceof Error)) throw error
      failure = error
    }
  }
  // 有候选请求失败时，不能把代理故障误报为当前版本缺少资源。
  if (failure) throw failure
}

async function loadGroup(runtime: AnimationRuntime, group: AssetGroup, version: string, signal: AbortSignal) {
  signal.throwIfAborted()
  const [images, ctor] = await Promise.all([
    Promise.all(group.imageIds.map(id => loadImage(`${proxyBase}/img/cjs/${id}.png`, signal))),
    loadAssetScript(runtime, group.scriptId, scriptUrl(group.scriptId, version)),
  ])
  signal.throwIfAborted()
  group.imageIds.forEach((id, i) => {
    runtime.images[id] = images[i]
  })
  signal.addEventListener(
    'abort',
    () => {
      group.imageIds.forEach((id, i) => {
        if (runtime.images[id] === images[i]) delete runtime.images[id]
      })
    },
    { once: true },
  )
  return ctor
}

export async function loadCharacter(
  runtime: AnimationRuntime,
  resource: Awaited<ReturnType<typeof loadEntry>>,
  signal: AbortSignal,
  gender: JobGender,
  versionOverride?: string,
) {
  const { id, entry, isJob } = resource
  if (versionOverride && !/^\d+$/.test(versionOverride)) throw new Error('版本号只能包含数字')
  const version = versionOverride || (await loadVersion(signal))
  const assets = isJob ? jobAssets(entry, gender) : { ...entry, shared: [] }
  const npc = await findAvailableGroup(assets.npc, version, signal)
  if (!npc) throw new Error(`未找到 ID ${id} 在版本 ${version} 下的本体动作资源，请检查版本号和代理配置`)

  signal.throwIfAborted()
  runtime.Game.version = Number(version) || version
  npc.imageIds.push(...assets.shared)
  const ctor = await loadGroup(runtime, npc, version, signal)

  const variant = variantOf(npc.scriptId)
  async function loadSpecial() {
    const special = await findAvailableGroup(assets.special, version, signal, variant)
    if (!special) return
    const effectCtor = await loadGroup(runtime, special, version, signal)
    return {
      type: 'effect' as const,
      ctor: effectCtor,
      key: special.scriptId,
      label: '奥义动画',
      hideCharacter: !/^(?:nsp|sp)_\d+_\d+$/i.test(special.scriptId),
    }
  }

  return { scriptId: npc.scriptId, ctor, loadSpecial, isJob }
}
