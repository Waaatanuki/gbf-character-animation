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
  timeline?: { duration: number }
  gotoAndPlay?: (frame: string | number) => void
  [name: string]: unknown
}

interface Stage {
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
  lib: Record<string, (new () => MovieClip) | undefined>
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
let onSpecialMotion: (() => void) | undefined

export function bindSpecialMotion(handler: () => void) {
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
          if (motion === 'mortal_A') onSpecialMotion?.()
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

const scriptCache = new Map<string, { src: string; request: Promise<void> }>()
const timeoutMs = 15000

export function loadScript(src: string) {
  // 同名脚本会覆盖全局构造函数，切回旧版本时也必须重新执行。
  const key = src.split('?')[0]
  const cached = scriptCache.get(key)
  if (cached?.src === src) return cached.request

  const request = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    const timer = window.setTimeout(() => fail('超时'), timeoutMs)
    function fail(reason: string) {
      window.clearTimeout(timer)
      script.remove()
      reject(new Error(`脚本加载${reason}: ${src}`))
    }
    script.src = src
    script.async = false
    script.dataset.cjs = src
    script.onload = () => {
      window.clearTimeout(timer)
      resolve()
    }
    script.onerror = () => fail('失败')
    document.head.appendChild(script)
  }).catch(error => {
    if (scriptCache.get(key)?.request === request) scriptCache.delete(key)
    throw error
  })
  scriptCache.set(key, { src, request })
  return request
}

export async function loadRuntime() {
  const runtime = setupGlobals()
  await loadScript(`${import.meta.env.BASE_URL}js/runtime/createjs.js`)
  if (!runtime.createjs?.Ticker) throw new Error('CreateJS 运行时不可用')
  runtime.createjs.Config?.setPixelRatio?.(1)
  return runtime
}

export function loadImage(src: string, signal: AbortSignal) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    signal.throwIfAborted()
    const image = new Image()
    image.crossOrigin = 'anonymous'
    const timer = window.setTimeout(() => finish(new Error(`图片加载超时: ${src}`)), timeoutMs)
    const abort = () => finish(signal.reason)
    function finish(error?: Error) {
      window.clearTimeout(timer)
      signal.removeEventListener('abort', abort)
      image.onload = image.onerror = null
      if (error) {
        image.removeAttribute('src')
        reject(error)
      } else resolve(image)
    }
    signal.addEventListener('abort', abort, { once: true })
    image.onload = () => finish()
    image.onerror = () => finish(new Error(`图片加载失败: ${src}`))
    image.src = src
  })
}
