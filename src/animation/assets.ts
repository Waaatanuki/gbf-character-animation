import { loadImage, loadScript, type AnimationRuntime } from './runtime'

interface AssetGroup {
  scriptId: string
  imageIds: string[]
}

interface ManifestEntry {
  npc: string[]
  special: string[]
}

type Manifest = Record<'characters' | 'skins' | 'enemies', Record<string, ManifestEntry>>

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

async function loadEntry(id: string, signal: AbortSignal) {
  const response = await fetch(`${import.meta.env.BASE_URL}data.json`, { signal })
  if (!response.ok) throw new Error('资源索引加载失败')
  const data = (await response.json()) as Manifest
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
  for (const group of groupImages(imageIds, variant)) {
    try {
      const response = await fetch(scriptUrl(group.scriptId, version), {
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      })
      if (response.ok) return group
    } catch {
      signal.throwIfAborted()
    }
  }
}

async function loadGroup(runtime: AnimationRuntime, group: AssetGroup, version: string, signal: AbortSignal) {
  signal.throwIfAborted()
  const [images] = await Promise.all([
    Promise.all(group.imageIds.map(id => loadImage(`${proxyBase}/img/cjs/${id}.png`, signal))),
    loadScript(scriptUrl(group.scriptId, version)),
  ])
  signal.throwIfAborted()
  group.imageIds.forEach((id, i) => {
    runtime.images[id] = images[i]
  })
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
  await loadGroup(runtime, npc, version, signal)

  const variant = variantOf(npc.scriptId)
  async function loadSpecial() {
    const special = await findAvailableGroup(entry.special ?? [], version, signal, variant)
    if (!special) return
    await loadGroup(runtime, special, version, signal)
    if (!runtime.lib[special.scriptId]) return
    return {
      type: 'effect' as const,
      key: special.scriptId,
      label: '奥义动画',
      hideCharacter: !/^nsp_\d+_\d+$/i.test(special.scriptId),
    }
  }

  return { scriptId: npc.scriptId, loadSpecial }
}
