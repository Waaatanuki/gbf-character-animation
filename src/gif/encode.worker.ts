import { createEncoder } from './encode'
import type { GifExportQualityOption } from './quality'

export type EncoderRequest =
  | { type: 'start'; quality: GifExportQualityOption }
  | { type: 'frame'; data: Uint8ClampedArray<ArrayBuffer> }
  | { type: 'finish'; ticks: number }

export type EncoderResponse =
  | { type: 'ready' }
  | { type: 'stored' }
  | { type: 'progress'; percent: number }
  | { type: 'done'; blob: Blob }
  | { type: 'error'; message: string }

let encoder: ReturnType<typeof createEncoder>
let queue = Promise.resolve()

function send(message: EncoderResponse) {
  postMessage(message)
}

async function handle(message: EncoderRequest) {
  switch (message.type) {
    case 'start':
      encoder = createEncoder(message.quality)
      send({ type: 'ready' })
      break
    case 'frame':
      await encoder.addFrame(message.data)
      send({ type: 'stored' })
      break
    case 'finish': {
      const blob = await encoder.finish(message.ticks, percent => send({ type: 'progress', percent }))
      send({ type: 'done', blob })
      break
    }
  }
}

self.onmessage = ({ data }: MessageEvent<EncoderRequest>) => {
  // 异步压缩也必须保持采集顺序，最后一帧处理完毕才能开始编码。
  queue = queue
    .then(() => handle(data))
    .catch(error => {
      send({ type: 'error', message: error instanceof Error ? error.message : String(error) })
    })
}
