import { createWriteStream } from 'node:fs'
import { link, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import process from 'node:process'
import { pipeline } from 'node:stream/promises'
import { parseArgs } from 'node:util'

const usage = 'pnpm download:resource <网址> [--dir 保存目录] [--name 文件名]'

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      dir: { type: 'string', default: 'resource/downloads' },
      name: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  })
  if (values.help) {
    console.log(usage)
    return
  }
  if (positionals.length !== 1) throw new Error(usage)

  const url = URL.parse(positionals[0])
  if (!url || !['http:', 'https:'].includes(url.protocol)) throw new Error('请输入有效的 HTTP 或 HTTPS 网址')

  const filename = values.name ?? decodeURIComponent(url.pathname.split('/').at(-1) ?? '')
  if (!filename.trim() || filename.startsWith('.') || /[/\\:*?"<>|]/.test(filename) || filename.includes('\0'))
    throw new Error('文件名无效，请用 --name 指定不含路径的文件名')

  const directory = resolve(values.dir)
  const destination = join(directory, filename)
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
    console.log(`已保存 ${destination}（${output.bytesWritten} 字节）`)
  } finally {
    await rm(tempDir, { recursive: true, force: true })
  }
}

main().catch(error => {
  const message = error instanceof Error ? error.message : String(error)
  console.error(error?.code === 'EEXIST' ? '目标已存在，请用 --name 指定其他文件名' : message)
  process.exitCode = 1
})
