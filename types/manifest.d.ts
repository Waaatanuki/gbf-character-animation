// 按脚本名保存图片后缀，空串表示同名图片。
export type AssetGroups = Record<string, string[]>

export interface ManifestEntry {
  npc: AssetGroups
  special: AssetGroups
}

export interface Manifest {
  characters: Record<string, ManifestEntry>
  skins: Record<string, ManifestEntry>
  enemies: Record<string, ManifestEntry>
  job: Record<string, { male: ManifestEntry; female: ManifestEntry; shared: string[] }>
}

export interface ResourceMeta {
  source: string
  gitBlob: string
  hash: string
  updatedAt: string
  version: string | null
  counts: Record<keyof Manifest, number>
}

declare global {
  const __RESOURCE_META__: ResourceMeta
}
