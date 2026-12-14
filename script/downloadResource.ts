import { createHash } from 'node:crypto'
import { createWriteStream } from 'node:fs'
import { link, lstat, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises'
import { dirname, extname, join, parse, resolve } from 'node:path'
import process from 'node:process'
import { pipeline } from 'node:stream/promises'
import { parseArgs } from 'node:util'

const usage = 'pnpm download:resource <本地 JSON 文件> [--dir 保存目录] [--dry-run]'
const concurrency = 4

function safeSegment(value: string) {
  if (!value.trim() || value.startsWith('.') || /[/\\:*?"<>|]/.test(value) || value.includes('\0'))
    throw new Error(`无效的文件名或路径片段 ${JSON.stringify(value)}`)
  return value
}

// 保留网址中的目录层级，避免不同用途的同名资源互相覆盖。
function resourcePath(url: URL) {
  const parts = url.pathname.slice(1).split('/')
  const filename = safeSegment(decodeURIComponent(parts.pop() ?? ''))
  const folders = parts.filter(Boolean).map(part => safeSegment(decodeURIComponent(part)))
  const host = safeSegment(url.host.replaceAll(':', '_'))
  if (!url.search) return join(host, ...folders, filename)

  // 区分查询参数不同的资源，不将参数原文写入文件名。
  const hash = createHash('sha256').update(url.search).digest('hex').slice(0, 12)
  const { name, ext } = parse(filename)
  return join(host, ...folders, `${name}-${hash}${ext}`)
}

async function readManifest(input: string) {
  const source = await readFile(input, 'utf8')
  const data: unknown = JSON.parse(source.replace(/^\uFEFF/, ''))
  if (!data || typeof data !== 'object' || !('urls' in data)) throw new Error('清单缺少顶层 urls 字段')
  if (!data.urls || typeof data.urls !== 'object') throw new Error('清单的 urls 字段必须是对象或数组')

  const seen = new Set<string>()
  const files = new Map<string, URL>()
  function collect(value: unknown, field: string) {
    if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) collect(child, `${field}.${key}`)
      return
    }

    const url = typeof value === 'string' ? URL.parse(value) : null
    if (!url || !['http:', 'https:'].includes(url.protocol) || url.username || url.password)
      throw new Error(`${field} 必须是有效的 HTTP 或 HTTPS 网址`)
    url.hash = ''
    if (seen.has(url.href)) return
    seen.add(url.href)

    const path = resourcePath(url)
    if (files.has(path)) throw new Error(`不同网址对应同一保存路径 ${path}`)
    files.set(path, url)
  }

  collect(data.urls, 'urls')
  if (!files.size) throw new Error('清单的 urls 字段中没有可下载的资源')
  return files
}

async function download(url: URL, destination: string) {
  const existing = await lstat(destination).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error
  })
  if (existing?.isFile()) return false
  if (existing) throw new Error('目标路径被目录或链接占用')

  const directory = dirname(destination)
  await mkdir(directory, { recursive: true })
  const tempDir = await mkdtemp(join(directory, '.download-'))
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(60_000) })
    if (response.status !== 200 || !response.body) {
      await response.body?.cancel()
      throw new Error(`资源请求失败，HTTP ${response.status}`)
    }

    // 完整写入后才创建目标文件，并发下载也不会覆盖同名文件。
    const tempPath = join(tempDir, 'content')
    const output = createWriteStream(tempPath)
    await pipeline(response.body, output)
    if (!output.bytesWritten) throw new Error('服务器返回了空文件')
    await link(tempPath, destination)
    return true
  } finally {
    await rm(tempDir, { recursive: true, force: true })
  }
}

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error)
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      dir: { type: 'string' },
      'dry-run': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (values.help) {
    console.log(usage)
    return
  }
  const [input] = positionals
  if (positionals.length !== 1 || extname(input).toLowerCase() !== '.json' || /^\w+:\/\//.test(input))
    throw new Error(usage)

  const files = await readManifest(input)
  const directory = resolve(values.dir ?? join('resource/downloads', safeSegment(parse(input).name)))
  console.log(`共 ${files.size} 个资源，保存目录 ${directory}`)
  if (values['dry-run']) {
    for (const path of files.keys()) console.log(path)
    return
  }

  const queue = files.entries()
  let saved = 0
  let skipped = 0
  let failed = 0
  async function worker() {
    for (const [path, url] of queue) {
      try {
        if (await download(url, join(directory, path))) saved++
        else skipped++
      } catch (error) {
        failed++
        console.error(`下载失败 ${path}（${message(error)}）`)
      }
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker))
  console.log(`已下载 ${saved}，跳过 ${skipped}，失败 ${failed}`)
  if (failed) process.exitCode = 1
}

main().catch(error => {
  console.error(message(error))
  process.exitCode = 1
})
