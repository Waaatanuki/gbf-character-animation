import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ResourceMeta } from '../types/manifest'
import { fetchGameVersion, withRetry } from '../worker/src/upstream'
import { normalizePayload } from './resource/normalize'
import { validateManifest } from './resource/validate'

const sourceUrl = 'https://raw.githubusercontent.com/MizaGBF/GBFAL/refs/heads/main/json/data.json'
const directory = fileURLToPath(new URL('../public/', import.meta.url))
const indexPath = join(directory, 'data.json')
const metaPath = join(directory, 'data.meta.json')

async function readLocal(path: string) {
  try {
    return await readFile(path, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
}

async function main() {
  const [oldIndex, oldMeta] = await Promise.all([readLocal(indexPath), readLocal(metaPath)])
  const previous: ResourceMeta | undefined = oldMeta ? JSON.parse(oldMeta) : undefined
  const raw = await withRetry(async () => {
    const response = await fetch(sourceUrl, { signal: AbortSignal.timeout(45000) })
    if (!response.ok) throw new Error(`远端 data.json 获取失败: ${response.status} ${response.statusText}`)
    return Buffer.from(await response.arrayBuffer())
  }, 1000)

  const data = normalizePayload(JSON.parse(raw.toString('utf8')))
  const counts = validateManifest(data, previous)
  const index = JSON.stringify(data)
  const hash = createHash('sha256').update(index).digest('hex')
  if (oldIndex === index && previous?.hash === hash) {
    console.log('动画资源索引没有变化')
    return
  }

  // 网站维护时仍可同步索引，保留上次成功取得的版本。
  const version = await fetchGameVersion({ init: { signal: AbortSignal.timeout(8000) } }).catch(() => undefined)
  const meta: ResourceMeta = {
    source: 'MizaGBF/GBFAL',
    gitBlob: createHash('sha1').update(`blob ${raw.length}\0`).update(raw).digest('hex'),
    hash,
    updatedAt: new Date().toISOString(),
    version: version ?? previous?.version ?? null,
    counts,
  }

  const temp = await mkdtemp(join(directory, '.sync-'))
  try {
    const nextIndex = join(temp, 'data.json')
    const nextMeta = join(temp, 'data.meta.json')
    await writeFile(nextIndex, index)
    await writeFile(nextMeta, JSON.stringify(meta, null, 2) + '\n')
    await rename(nextIndex, indexPath)
    try {
      await rename(nextMeta, metaPath)
    } catch (error) {
      if (oldIndex === undefined) await rm(indexPath)
      else {
        await writeFile(nextIndex, oldIndex)
        await rename(nextIndex, indexPath)
      }
      throw error
    }
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
  console.log('已更新动画资源索引', meta)
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
