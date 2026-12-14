import type { Action, Player } from '../animation/player'
import type { GifExportQualityOption } from './quality'
import type { EncoderRequest, EncoderResponse } from './encode.worker'

function captureGifFrame(
  context: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  quality: GifExportQualityOption,
  mirrored: boolean,
) {
  context.clearRect(0, 0, quality.width, quality.height)

  if (mirrored) {
    context.save()
    context.translate(quality.width, 0)
    context.scale(-1, 1)
    context.drawImage(sourceCanvas, 0, 0, quality.width, quality.height)
    context.restore()
  } else {
    context.drawImage(sourceCanvas, 0, 0, quality.width, quality.height)
  }

  return context.getImageData(0, 0, quality.width, quality.height).data
}

function sanitizeGifName(name: string) {
  return name
    .replace(/[<>:"/\\|?*]+/g, '_')
    .split('')
    .map(char => (char.charCodeAt(0) < 32 ? '_' : char))
    .join('')
    .replace(/[. ]+$/g, '')
    .trim()
}

function downloadGif(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

interface ExportOptions {
  characterId: string
  quality: GifExportQualityOption
  mirrored: boolean
  signal: AbortSignal
  onProgress: (status: string) => void
}

async function recordGif(player: Player, action: Action, options: ExportOptions) {
  const { quality, mirrored, signal, onProgress } = options
  signal.throwIfAborted()
  const canvas = document.createElement('canvas')
  canvas.width = quality.width
  canvas.height = quality.height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('无法创建 GIF 导出画布')
  context.imageSmoothingQuality = 'high'
  const worker = new Worker(new URL('./encode.worker.ts', import.meta.url), { type: 'module' })
  let unsubscribe: (() => void) | undefined
  let timer: number | undefined
  let abort: (() => void) | undefined
  let ticks = 0
  let pending = 0

  function send(message: EncoderRequest) {
    worker.postMessage(message, message.type === 'frame' ? [message.data.buffer] : [])
  }

  try {
    return await new Promise<Blob>((resolve, reject) => {
      function resetTimeout(ms: number) {
        window.clearTimeout(timer)
        timer = window.setTimeout(() => reject(new Error('导出超时，请保持页面可见后重试')), ms)
      }

      abort = () => reject(signal.reason)
      signal.addEventListener('abort', abort, { once: true })
      worker.onerror = event => reject(new Error(event.message || '无法启动 GIF 编码器'))
      worker.onmessageerror = () => reject(new Error('无法读取 GIF 编码结果'))
      worker.onmessage = ({ data }: MessageEvent<EncoderResponse>) => {
        switch (data.type) {
          case 'ready':
            // 编码器加载完再重播动作，避免慢网络下积压原始帧。
            try {
              player.play(action)
              resetTimeout(8000)
              unsubscribe = player.onFrame(capture)
            } catch (error) {
              reject(error)
            }
            break
          case 'stored':
            pending--
            break
          case 'progress':
            resetTimeout(30000)
            onProgress(`编码中 ${data.percent}%`)
            break
          case 'done':
            resolve(data.blob)
            break
          case 'error':
            reject(new Error(data.message))
        }
      }

      const capture = (cycles: number) => {
        try {
          resetTimeout(8000)
          if (ticks % quality.tickStep === 0) {
            // 限制尚未压缩的帧数，避免低性能设备积压整段原始画面。
            if (pending >= 16) throw new Error('帧处理速度不足，请降低导出画质后重试')
            const data = captureGifFrame(context, player.canvas, quality, mirrored)
            send({ type: 'frame', data })
            pending++
            onProgress(`录制中 · ${ticks / quality.tickStep + 1} 帧`)
          }
          ticks++
          if (cycles > 0 || ticks >= quality.maxTicks) {
            unsubscribe?.()
            unsubscribe = undefined
            onProgress('编码中 0%')
            resetTimeout(30000)
            send({ type: 'finish', ticks })
          }
        } catch (error) {
          reject(error)
        }
      }
      resetTimeout(30000)
      send({ type: 'start', quality })
    })
  } finally {
    window.clearTimeout(timer)
    if (abort) signal.removeEventListener('abort', abort)
    unsubscribe?.()
    worker.terminate()
  }
}

export async function exportGif(player: Player, action: Action, options: ExportOptions) {
  const blob = await recordGif(player, action, options)
  options.signal.throwIfAborted()
  const name = `${sanitizeGifName(options.characterId)}_${sanitizeGifName(action.label)}${options.mirrored ? '_mirror' : ''}.gif`
  downloadGif(blob, name)
}
