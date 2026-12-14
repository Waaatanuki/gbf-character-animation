import { hasAssetScript, loadAssetScript, loadImage, type AnimationRuntime } from './runtime'

interface AssetGroup {
  scriptId: string
  imageIds: string[]
}

interface ManifestEntry {
  npc: string[]
  special: string[]
}

type Manifest = Record<'characters' | 'skins' | 'enemies', Record<string, ManifestEntry>>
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
    const scriptId = id.replace(/_[a-z]$/i, '')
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

async function loadEntry(id: string, signal: AbortSignal) {
  // 多次切换角色共用索引，单次加载取消不影响其他调用。
  manifest ??= fetchManifest().catch(error => {
    manifest = undefined
    throw error
  })
  const data = await manifest
  signal.throwIfAborted()
  const entry = data.enemies?.[id] ?? data.skins?.[id] ?? data.characters?.[id]
  if (!entry) throw new Error(`未找到 ID ${id} 的资源索引`)
  return entry
}

async function loadVersion(signal: AbortSignal) {
  const response = await fetch(`${proxyBase}/version`, { signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]) })
  if (!response.ok || !response.headers.get('content-type')?.includes('application/json'))
    throw new Error('版本接口请求失败，请检查代理地址或同源路由配置')
  const { version } = (await response.json()) as { version?: string }
  if (!version || !/^\d+$/.test(version)) throw new Error('版本接口未返回合法的资源版本号')
  return version
}

async function findAvailableGroup(imageIds: string[], version: string, signal: AbortSignal, variant?: string) {
  const deadline = AbortSignal.timeout(15000)
  for (const group of groupImages(imageIds, variant)) {
    signal.throwIfAborted()
    const url = scriptUrl(group.scriptId, version)
    if (hasAssetScript(group.scriptId, url)) return group
    try {
      const probe = AbortSignal.any([signal, deadline, AbortSignal.timeout(5000)])
      let response = await fetch(url, { method: 'HEAD', signal: probe })
      if (response.status === 405 || response.status === 501) {
        response = await fetch(url, { signal: probe })
        await response.body?.cancel()
      }
      if (response.ok) return group
    } catch {
      signal.throwIfAborted()
      if (deadline.aborted) throw new Error('资源探测超时，请检查网络或代理配置')
    }
  }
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
  id: string,
  signal: AbortSignal,
  versionOverride?: string,
) {
  if (!id) throw new Error('请输入角色、皮肤或敌人 ID')
  if (versionOverride && !/^\d+$/.test(versionOverride)) throw new Error('版本号只能包含数字')
  const [entry, version] = await Promise.all([loadEntry(id, signal), versionOverride || loadVersion(signal)])
  const npc = await findAvailableGroup(entry.npc ?? [], version, signal)
  if (!npc) throw new Error(`未找到 ID ${id} 在版本 ${version} 下的本体动作资源，请检查版本号和代理配置`)

  signal.throwIfAborted()
  runtime.Game.version = Number(version) || version
  const ctor = await loadGroup(runtime, npc, version, signal)

  const variant = variantOf(npc.scriptId)
  async function loadSpecial() {
    const special = await findAvailableGroup(entry.special ?? [], version, signal, variant)
    if (!special) return
    const effectCtor = await loadGroup(runtime, special, version, signal)
    return {
      type: 'effect' as const,
      ctor: effectCtor,
      key: special.scriptId,
      label: '奥义动画',
      hideCharacter: !/^nsp_\d+_\d+$/i.test(special.scriptId),
    }
  }

  return { scriptId: npc.scriptId, ctor, loadSpecial }
}
