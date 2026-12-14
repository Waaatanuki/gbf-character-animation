import type { Action, Player } from '../animation/player'
import type { GifExportQualityOption } from './quality'
import { encodeGif } from './encode'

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

function downloadGif(bytes: Uint8Array, fileName: string) {
  const buffer = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(buffer).set(bytes)
  const blob = new Blob([buffer], { type: 'image/gif' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  URL.revokeObjectURL(url)
}

function recordFrames(
  player: Player,
  action: Action,
  quality: GifExportQualityOption,
  mirrored: boolean,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  const canvas = document.createElement('canvas')
  canvas.width = quality.width
  canvas.height = quality.height
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) throw new Error('无法创建 GIF 导出画布')
  context.imageSmoothingQuality = 'high'
  player.play(action)

  return new Promise<Uint8ClampedArray[]>((resolve, reject) => {
    const frames: Uint8ClampedArray[] = []
    let ticks = 0
    const abort = () => finish(signal.reason)
    function finish(error?: unknown) {
      unsubscribe()
      signal.removeEventListener('abort', abort)
      if (error) reject(error)
      else resolve(frames)
    }

    const unsubscribe = player.onFrame(cycles => {
      try {
        ticks++
        if (ticks === 1 || ticks % quality.tickStep === 0)
          frames.push(captureGifFrame(context, player.canvas, quality, mirrored))
        if (cycles > 0 || ticks >= quality.maxTicks) finish()
      } catch (error) {
        finish(error)
      }
    })
    signal.addEventListener('abort', abort, { once: true })
  })
}

export async function exportGif(
  player: Player,
  action: Action,
  options: {
    characterId: string
    quality: GifExportQualityOption
    mirrored: boolean
    signal: AbortSignal
  },
) {
  const { quality, mirrored, characterId, signal } = options
  const frames = await recordFrames(player, action, quality, mirrored, signal)
  signal.throwIfAborted()
  const name = `${sanitizeGifName(characterId)}_${sanitizeGifName(action.label)}${mirrored ? '_mirror' : ''}.gif`
  downloadGif(encodeGif(frames, quality), name)
}
