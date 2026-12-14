import { mkdir, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { fetchGameVersion, withRetry } from '../worker/src/upstream'

const sourceUrl = 'https://raw.githubusercontent.com/MizaGBF/GBFAL/refs/heads/main/json/data.json'
const outputPath = fileURLToPath(new URL('../public/data.json', import.meta.url))

interface CharacterAnimationEntry {
  npc: string[]
  special: string[]
}

interface ResourcePayload {
  characters: Record<string, CharacterAnimationEntry>
  skins: Record<string, CharacterAnimationEntry>
  enemies: Record<string, CharacterAnimationEntry>
}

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

function normalizePayload(source: unknown): ResourcePayload {
  const characters = pickAnimationEntries((source as Record<string, unknown>)?.characters, characterEntryIndexes)
  const skins = pickAnimationEntries((source as Record<string, unknown>)?.skins, characterEntryIndexes)
  const enemies = pickAnimationEntries((source as Record<string, unknown>)?.enemies, enemyEntryIndexes)
  return { characters, skins, enemies }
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

  const result: Record<string, CharacterAnimationEntry> = {}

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
  const version = await fetchGameVersion({ delayMs: 1000 })
  if (!version) throw new Error('未能从首页提取版本号')

  await mkdir(dirname(outputPath), { recursive: true })
  await writeFile(outputPath, JSON.stringify(payload), 'utf8')

  console.log(`已写入 ${outputPath}`)
  console.log(`version: ${version}`)
  console.log(`characters: ${Object.keys(payload.characters).length}`)
  console.log(`skins: ${Object.keys(payload.skins).length}`)
  console.log(`enemies: ${Object.keys(payload.enemies).length}`)
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
