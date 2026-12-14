import type { AssetGroups, Manifest, ManifestEntry } from '../../types/manifest'

function imageIds(value: unknown, field: string) {
  if (!Array.isArray(value)) throw new Error(`${field} 缺少图片列表`)
  const ids = new Set<string>()
  for (const file of value) {
    if (typeof file !== 'string' || !/^\w+\.(png|jpg)$/i.test(file)) throw new Error(`${field} 图片格式异常`)
    // 敌人索引中少量 JPG 是背景图，CJS 图片接口仅支持 PNG。
    if (/\.png$/i.test(file)) ids.add(file.slice(0, -4))
  }
  return [...ids]
}

function groupImages(images: string[]): AssetGroups {
  const groups = new Map<string, string[]>()
  for (const id of images) {
    const script = id.replace(/_(?:[a-z]|head)$/i, '')
    const group = groups.get(script) ?? []
    group.push(id.slice(script.length))
    groups.set(script, group)
  }
  return Object.fromEntries(groups)
}

// 主角按性别分组，共用贴图随每个候选本体加载。
function jobEntry(npc: string[], special: string[]) {
  const body: [string[], string[]] = [[], []]
  const shared: string[] = []
  for (const id of npc) {
    const match = id.match(/^\w+?_[a-z]+_([01])_\d+/i)
    if (match) body[Number(match[1])].push(id)
    else shared.push(id)
  }
  function entry(gender: 0 | 1): ManifestEntry {
    const effects = special.filter(id => id.match(/^sp_\d+_([01])(?:_|$)/)?.[1] === String(gender))
    return { npc: groupImages(body[gender]), special: groupImages(effects) }
  }
  return { male: entry(0), female: entry(1), shared }
}

const fields = {
  characters: [0, 2],
  skins: [0, 2],
  enemies: [1, 4],
  job: [7, 9],
} as const

export function normalizePayload(source: unknown): Manifest {
  const result: Manifest = { characters: {}, skins: {}, enemies: {}, job: {} }
  for (const key of Object.keys(fields) as (keyof Manifest)[]) {
    const entries = (source as Record<string, unknown>)?.[key]
    if (!entries || typeof entries !== 'object' || Array.isArray(entries)) throw new Error(`缺少有效的 ${key} 分类`)
    const [bodyIndex, effectIndex] = fields[key]
    for (const [id, value] of Object.entries(entries)) {
      if (!/^\d+$/.test(id) || !Array.isArray(value)) throw new Error(`${key}.${id} 结构异常`)
      const npc = imageIds(value[bodyIndex], `${key}.${id}.npc`)
      const special = imageIds(value[effectIndex], `${key}.${id}.special`)
      if (!npc.length) continue
      if (key === 'job') {
        result.job[id] = jobEntry(npc, special)
      } else {
        result[key][id] = { npc: groupImages(npc), special: groupImages(special) }
      }
    }
  }
  return result
}
