import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import type { Manifest, ManifestEntry } from '../types/manifest'
import { fetchGameVersion, withRetry } from '../worker/src/upstream'

const sourceUrl = 'https://raw.githubusercontent.com/MizaGBF/GBFAL/refs/heads/main/json/data.json'
const outputPath = fileURLToPath(new URL('../public/data.json', import.meta.url))

interface AnimationEntryIndexes {
  npc: number
  special: number
}

const characterEntryIndexes: AnimationEntryIndexes = {
  npc: 0,
  special: 2,
}

const enemyEntryIndexes: AnimationEntryIndexes = {
  npc: 1,
  special: 4,
}

function normalizePayload(source: unknown): Manifest {
  const characters = pickAnimationEntries((source as Record<string, unknown>)?.characters, characterEntryIndexes)
  const skins = pickAnimationEntries((source as Record<string, unknown>)?.skins, characterEntryIndexes)
  const enemies = pickAnimationEntries((source as Record<string, unknown>)?.enemies, enemyEntryIndexes)
  const job = pickAnimationEntries((source as Record<string, unknown>)?.job, { npc: 7, special: 9 })
  if (!Object.keys(job).length) throw new Error('未找到主角职业及皮肤数据')
  return { characters, skins, enemies, job }
}

function normalizeAssetList(value: unknown) {
  if (!Array.isArray(value)) return []

  return value
    .filter((item): item is string => typeof item === 'string' && item.length > 0)
    .map(item => item.replace(/\.png$/i, ''))
    .filter(id => /^\w+$/.test(id))
}

function pickAnimationEntries(entries: unknown, indexes: AnimationEntryIndexes) {
  if (!entries || typeof entries !== 'object') return {}

  const result: Record<string, ManifestEntry> = {}

  for (const [id, value] of Object.entries(entries)) {
    if (!Array.isArray(value)) continue

    const npc = normalizeAssetList(value[indexes.npc])
    const special = normalizeAssetList(value[indexes.special])
    if (!npc.length && !special.length) continue

    result[id] = { npc, special }
  }

  return result
}

async function main() {
  const source = await withRetry(async () => {
    const response = await fetch(sourceUrl)
    if (!response.ok) throw new Error(`远端 data.json 获取失败: ${response.status} ${response.statusText}`)

    return response.json()
  }, 1000)
  const payload = normalizePayload(source)

  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, JSON.stringify(payload), 'utf8')

  console.log(`已写入 ${outputPath}`)
  console.log(`characters: ${Object.keys(payload.characters).length}`)
  console.log(`skins: ${Object.keys(payload.skins).length}`)
  console.log(`enemies: ${Object.keys(payload.enemies).length}`)
  console.log(`job: ${Object.keys(payload.job).length}`)

  // 版本号只用于诊断，游戏首页不可用时也能更新 GBFAL 索引。
  const version = await fetchGameVersion({ init: { signal: AbortSignal.timeout(8000) } }).catch(() => undefined)
  if (version) console.log(`version: ${version}`)
  else console.warn('未能获取游戏资源版本号，索引已更新')
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
