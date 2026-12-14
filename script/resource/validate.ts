import type { Manifest, ResourceMeta } from '../../types/manifest'

export function validateManifest(data: Manifest, previous?: ResourceMeta) {
  const counts = {
    characters: Object.keys(data.characters).length,
    skins: Object.keys(data.skins).length,
    enemies: Object.keys(data.enemies).length,
    job: Object.keys(data.job).length,
  }
  for (const key of Object.keys(counts) as (keyof Manifest)[]) {
    const before = previous?.counts[key] ?? 0
    if (!counts[key] || counts[key] < before * 0.9)
      throw new Error(`${key} 数量异常（${before} → ${counts[key]}），停止更新`)
  }

  for (const [id, job] of Object.entries(data.job)) {
    if (!Object.keys(job.male.npc).length && !Object.keys(job.female.npc).length)
      throw new Error(`主角 ${id} 缺少可用的本体脚本`)
  }
  for (const gender of ['male', 'female'] as const) {
    const script = gender === 'male' ? 'vss_sw_0_01' : 'vss_sw_1_01'
    const images = data.job['310901']?.[gender].npc[script]
    if (!images?.includes('_a') || !images.includes('_b'))
      throw new Error(`默认主角 310901 的 ${gender} 本体资源不完整`)
  }
  return counts
}
