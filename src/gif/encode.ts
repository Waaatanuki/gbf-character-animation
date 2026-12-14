import { applyPalette, GIFEncoder, quantize } from 'gifenc'
import { framesPerSecond } from '../animation/player'
import type { GifExportQualityOption } from './quality'

const samplesPerFrame = 1024
const maxStoredBytes = 128 * 1024 * 1024

export function createEncoder(quality: GifExportQualityOption) {
  const { width, height, tickStep, maxTicks, maxColors } = quality
  const frames: Blob[] = []
  const samples = new Uint32Array(Math.ceil(maxTicks / tickStep) * samplesPerFrame)
  let sampleCount = 0
  let storedBytes = 0
  let left = width
  let top = height
  let right = -1
  let bottom = -1

  async function addFrame(data: Uint8ClampedArray<ArrayBuffer>) {
    const pixels = new Uint32Array(data.buffer)
    // 每帧从可见像素中均匀抽样。全局调色板只保存有限样本，透明色单独预留。
    const start = sampleCount
    let visible = 0
    for (let i = 0; i < pixels.length; i++) {
      if (data[i * 4 + 3] < 128) {
        pixels[i] = 0
        continue
      }
      const x = i % width
      const y = Math.floor(i / width)
      left = Math.min(left, x)
      top = Math.min(top, y)
      right = Math.max(right, x)
      bottom = Math.max(bottom, y)

      visible++
      if (visible <= samplesPerFrame) samples[sampleCount++] = pixels[i]
      else {
        const slot = Math.floor(Math.random() * visible)
        if (slot < samplesPerFrame) samples[start + slot] = pixels[i]
      }
    }

    // 所有帧共用裁剪区域，先无损压缩，等动作结束后再逐帧解压编码。
    const stream = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'))
    const compressed = await new Response(stream).blob()
    storedBytes += compressed.size
    if (storedBytes > maxStoredBytes) throw new Error('录制数据过大，请降低导出画质后重试')
    frames.push(compressed)
  }

  async function finish(ticks: number, progress: (percent: number) => void) {
    if (!sampleCount) throw new Error('未采集到可见画面，请检查动作或资源')
    const palette = quantize(new Uint8Array(samples.slice(0, sampleCount).buffer), maxColors - 1, { format: 'rgb444' })
    const transparentIndex = palette.length
    const gifPalette = [...palette, [0, 0, 0]]
    const gif = GIFEncoder()
    const x = Math.max(0, left - 1)
    const y = Math.max(0, top - 1)
    const w = Math.min(width, right + 2) - x
    const h = Math.min(height, bottom + 2) - y
    const cropped = new Uint8Array(w * h * 4)
    const count = frames.length
    let elapsed = 0

    for (let i = 0; i < count; i++) {
      const stream = frames.shift()!.stream().pipeThrough(new DecompressionStream('deflate'))
      const frame = new Uint8Array(await new Response(stream).arrayBuffer())
      for (let row = 0; row < h; row++) {
        const start = ((y + row) * width + x) * 4
        cropped.set(frame.subarray(start, start + w * 4), row * w * 4)
      }
      const bitmap = applyPalette(cropped, palette, 'rgb444')
      for (let j = 0; j < bitmap.length; j++) {
        if (!cropped[j * 4 + 3]) bitmap[j] = transparentIndex
      }

      // GIF 的延迟单位是百分之一秒。按累计时间取整，最后一帧只占剩余时长。
      const end = Math.round((Math.min((i + 1) * tickStep, ticks) * 100) / framesPerSecond)
      gif.writeFrame(bitmap, w, h, {
        palette: i === 0 ? gifPalette : undefined,
        delay: (end - elapsed) * 10,
        repeat: 0,
        transparent: true,
        transparentIndex,
        dispose: 2,
      })
      elapsed = end
      progress(Math.round(((i + 1) * 100) / count))
    }
    gif.finish()
    return new Blob([gif.bytesView()], { type: 'image/gif' })
  }

  return { addFrame, finish }
}
