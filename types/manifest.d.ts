export interface ManifestEntry {
  npc: string[]
  special: string[]
}

export type Manifest = Record<'characters' | 'skins' | 'enemies' | 'job', Record<string, ManifestEntry>>
