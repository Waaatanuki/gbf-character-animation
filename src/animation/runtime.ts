import { requestResource } from './request'

export interface MovieClip {
  scaleX: number
  scaleY: number
  x: number
  y: number
  loop: boolean
  visible: boolean
  framerate?: number
  currentFrame: number
  totalFrames?: number
  timeline?: { duration: number; getLabels?: () => { label: string }[] }
  gotoAndPlay?: (frame: string | number) => void
  [name: string]: unknown
}

interface Stage extends EventListenerObject {
  canvas: HTMLCanvasElement | null
  enableDOMEvents: (enabled: boolean) => void
  addChild: (child: MovieClip) => void
  removeChild: (child: MovieClip) => void
  removeAllChildren: () => void
  update: () => void
}

type TickListener = Stage | (() => void)

export interface AnimationRuntime {
  Game: { setting?: { cjs_mode: number }; version?: number | string; imgUri?: string }
  images: Record<string, HTMLImageElement>
  ss: Record<string, unknown>
  lib: Record<string, ClipConstructor | undefined>
  createjs: {
    Stage: new (canvas: HTMLCanvasElement) => Stage
    Config?: { setPixelRatio?: (ratio: number) => void }
    Ticker: {
      setFPS?: (fps: number, force: boolean) => void
      addEventListener: (name: 'tick', listener: TickListener) => void
      removeEventListener: (name: 'tick', listener: TickListener) => void
    }
  }
  require?: (deps: string[], callback?: (...modules: unknown[]) => void) => void
  define?: (name: unknown, deps?: unknown, factory?: unknown) => void
}

// 资源脚本通过全局 AMD 模块触发动作，回调只在当前舞台存活期间有效。
let onSpecialMotion: ((motion: string) => void) | undefined

export function bindSpecialMotion(handler: (motion: string) => void) {
  onSpecialMotion = handler
  return () => {
    if (onSpecialMotion === handler) onSpecialMotion = undefined
  }
}

function setupGlobals() {
  const runtime = window as unknown as AnimationRuntime
  runtime.Game ??= {}
  runtime.Game.setting ??= { cjs_mode: 0 }
  runtime.Game.version ??= -1
  runtime.Game.imgUri ??= ''
  runtime.lib ??= {}
  runtime.images ??= {}
  runtime.ss ??= {}

  if (typeof runtime.require !== 'function') {
    const extension = new Proxy<Record<string, (motion: string) => void>>(
      {
        mChangeMotion(motion) {
          if (typeof motion === 'string' && motion.startsWith('mortal_')) onSpecialMotion?.(motion)
        },
      },
      { get: (target, key: string) => target[key] ?? (() => {}) },
    )
    const sound = new Proxy({}, { get: () => () => {} })
    runtime.require = (deps, callback) => {
      callback?.(
        ...deps.map(dep => {
          if (dep === 'lib/raid/extension') return extension
          if (dep === 'lib/sound') return sound
          return {}
        }),
      )
    }
  }

  // 兼容 CreateJS 的 define({...}) 和 define(name, deps, factory) 两种导出方式。
  if (typeof runtime.define !== 'function') {
    function define(name: unknown, deps?: unknown, factory?: unknown) {
      const value = typeof factory === 'function' ? factory() : typeof deps === 'function' ? deps() : name
      if (value && typeof value === 'object') runtime.createjs = { ...runtime.createjs, ...value }
    }
    runtime.define = Object.assign(define, { amd: {} })
  }
  return runtime
}

export type ClipConstructor = new () => MovieClip
const scriptCache = new Map<string, { src: string; request: Promise<ClipConstructor> }>()
let runtimeReady: Promise<void> | undefined
const timeoutMs = 15000

// 标签的 error 事件没有 HTTP 状态，先检查实际响应，再用临时地址加载，避免失败后重复请求。
async function fetchAsset(src: string, kind: '脚本' | '贴图', signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(timeoutMs)
  const response = await requestResource(src, signal ? AbortSignal.any([signal, timeout]) : timeout)
  if (response.status === 404 || response.status === 410)
    throw new Error(`未找到${kind} ${src}，请检查角色 ID 和版本号`)
  if (!response.ok) throw new Error(`${kind}加载失败（HTTP ${response.status}），请稍后重试`)
  const blob = await response.blob()
  if (kind === '脚本' && !/^(text|application)\/(javascript|ecmascript)\b/i.test(blob.type))
    throw new Error('脚本格式异常，请检查资源代理配置')
  return URL.createObjectURL(blob)
}

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    const timer = window.setTimeout(() => finish('超时'), timeoutMs)
    function finish(reason?: string) {
      window.clearTimeout(timer)
      script.onload = script.onerror = null
      script.remove()
      if (reason) reject(new Error(`脚本加载${reason}: ${src}`))
      else resolve()
    }
    script.src = src
    script.async = false
    script.onload = () => finish()
    script.onerror = () => finish('失败')
    document.head.appendChild(script)
  })
}

export function hasAssetScript(id: string, src: string) {
  return scriptCache.get(id)?.src === src
}

export function loadAssetScript(runtime: AnimationRuntime, id: string, src: string) {
  // 不同版本共用全局注册表。同名脚本按顺序执行，只接受本次注册的构造函数。
  const previous = scriptCache.get(id)
  if (previous?.src === src) return previous.request

  const request = (async () => {
    if (previous) await previous.request.catch(() => undefined)
    const url = await fetchAsset(src, '脚本')
    delete runtime.lib[id]
    try {
      await loadScript(url)
    } finally {
      URL.revokeObjectURL(url)
    }
    const ctor = runtime.lib[id]
    if (typeof ctor !== 'function') throw new Error(`脚本未注册资源 ${id}，请检查版本号`)
    return ctor
  })().catch(error => {
    if (scriptCache.get(id)?.request === request) scriptCache.delete(id)
    throw error
  })
  scriptCache.set(id, { src, request })
  return request
}

export async function loadRuntime() {
  const runtime = setupGlobals()
  runtimeReady ??= loadScript('/js/runtime/createjs.js')
  try {
    await runtimeReady
    if (!runtime.createjs?.Ticker) throw new Error('CreateJS 运行时不可用')
  } catch (error) {
    runtimeReady = undefined
    throw error
  }
  runtime.createjs.Config?.setPixelRatio?.(1)
  return runtime
}

// 仅缓存已加载的图片，取消中的请求不会影响下一个角色。
const imageCache = new Map<string, HTMLImageElement>()
const pixelLimit = 8 * 1024 * 1024
let cachedPixels = 0

function rememberImage(src: string, image: HTMLImageElement) {
  const pixels = image.naturalWidth * image.naturalHeight
  if (pixels > pixelLimit || imageCache.has(src)) return
  for (const [key, old] of imageCache) {
    if (cachedPixels + pixels <= pixelLimit && imageCache.size < 32) break
    imageCache.delete(key)
    cachedPixels -= old.naturalWidth * old.naturalHeight
  }
  imageCache.set(src, image)
  cachedPixels += pixels
}

export async function loadImage(src: string, signal: AbortSignal) {
  signal.throwIfAborted()
  const cached = imageCache.get(src)
  if (cached) {
    imageCache.delete(src)
    imageCache.set(src, cached)
    return cached
  }
  const url = await fetchAsset(src, '贴图', signal)
  const image = new Image()
  try {
    image.src = url
    await image.decode()
  } catch {
    throw new Error(`贴图解码失败: ${src}`)
  } finally {
    URL.revokeObjectURL(url)
  }
  signal.throwIfAborted()
  rememberImage(src, image)
  return image
}
