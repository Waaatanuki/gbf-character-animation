import { applyPalette, GIFEncoder, quantize } from 'gifenc'
import type { GifExportQualityOption } from './quality'
import { framesPerSecond } from '../animation/player'

interface GifFrameSet {
  frames: Uint8ClampedArray[]
  width: number
  height: number
}

interface PixelBounds {
  left: number
  top: number
  right: number
  bottom: number
}

function findTransparentIndex(palette: number[][]) {
  return palette.findIndex(color => color[3] === 0)
}

function findOpaqueBounds(frame: Uint8ClampedArray, width: number, height: number) {
  let left = width
  let top = height
  let right = -1
  let bottom = -1

  for (let y = 0; y < height; y += 1) {
    const rowOffset = y * width * 4
    for (let x = 0; x < width; x += 1) {
      if (frame[rowOffset + x * 4 + 3] === 0) continue

      if (x < left) left = x
      if (y < top) top = y
      if (x > right) right = x
      if (y > bottom) bottom = y
    }
  }

  if (right < 0 || bottom < 0) return null

  return { left, top, right, bottom }
}

function trimGifFrames(frames: Uint8ClampedArray[], width: number, height: number, padding = 1): GifFrameSet {
  let bounds: PixelBounds | null = null

  for (const frame of frames) {
    const currentBounds = findOpaqueBounds(frame, width, height)
    if (!currentBounds) continue

    if (!bounds) {
      bounds = currentBounds
      continue
    }

    bounds.left = Math.min(bounds.left, currentBounds.left)
    bounds.top = Math.min(bounds.top, currentBounds.top)
    bounds.right = Math.max(bounds.right, currentBounds.right)
    bounds.bottom = Math.max(bounds.bottom, currentBounds.bottom)
  }

  if (!bounds) {
    return {
      frames,
      width,
      height,
    }
  }

  const left = Math.max(0, bounds.left - padding)
  const top = Math.max(0, bounds.top - padding)
  const right = Math.min(width - 1, bounds.right + padding)
  const bottom = Math.min(height - 1, bounds.bottom + padding)
  const trimmedWidth = Math.max(1, right - left + 1)
  const trimmedHeight = Math.max(1, bottom - top + 1)

  if (trimmedWidth === width && trimmedHeight === height && left === 0 && top === 0) {
    return {
      frames,
      width,
      height,
    }
  }

  const trimmedFrames = frames.map(frame => {
    const nextFrame = new Uint8ClampedArray(trimmedWidth * trimmedHeight * 4)

    for (let y = 0; y < trimmedHeight; y += 1) {
      const sourceStart = ((top + y) * width + left) * 4
      const sourceEnd = sourceStart + trimmedWidth * 4
      nextFrame.set(frame.subarray(sourceStart, sourceEnd), y * trimmedWidth * 4)
    }

    return nextFrame
  })

  return {
    frames: trimmedFrames,
    width: trimmedWidth,
    height: trimmedHeight,
  }
}

export function encodeGif(frames: Uint8ClampedArray[], quality: GifExportQualityOption) {
  const gifExportDelay = Math.round((1000 * quality.tickStep) / framesPerSecond)
  const trimmedFrameSet = trimGifFrames(frames, quality.width, quality.height)
  const rgba = new Uint8Array(trimmedFrameSet.frames.length * trimmedFrameSet.frames[0].length)
  let offset = 0
  for (const frame of trimmedFrameSet.frames) {
    rgba.set(frame, offset)
    offset += frame.length
  }

  const palette = quantize(rgba, quality.maxColors, {
    format: 'rgba4444',
    oneBitAlpha: true,
    clearAlpha: false,
  })
  const transparentIndex = findTransparentIndex(palette)

  const gif = GIFEncoder()
  trimmedFrameSet.frames.forEach((frame, index) => {
    const bitmap = applyPalette(frame, palette, 'rgba4444')
    gif.writeFrame(bitmap, trimmedFrameSet.width, trimmedFrameSet.height, {
      palette: index === 0 ? palette : undefined,
      delay: gifExportDelay,
      repeat: 0,
      transparent: transparentIndex >= 0,
      transparentIndex: transparentIndex >= 0 ? transparentIndex : 0,
      // 透明背景动画必须在下一帧前清掉上一帧，否则移动角色会留下残影。
      dispose: 2,
    })
  })
  gif.finish()
  return gif.bytes()
}
