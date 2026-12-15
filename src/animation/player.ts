import { resolveMotions, type ResourceKind, type Motion } from './motions'
import { bindSpecialMotion, type AnimationRuntime, type ClipConstructor, type MovieClip } from './runtime'

export const stageSize = 640
export const framesPerSecond = 30

type Effect = { type: 'effect'; key: string; label: string; hideCharacter: boolean; ctor: ClipConstructor }
export type Action = Motion | Effect

function child(clip: MovieClip, key: string) {
  return clip[key] as MovieClip | undefined
}

function isFinished(clip: MovieClip | undefined, ticks: number) {
  const frames = clip?.totalFrames ?? clip?.timeline?.duration ?? 0
  // 部分敌人会在时间轴末尾的空帧之前主动 stop()。
  return clip && frames > 0 && (clip.currentFrame >= frames - 1 || ticks >= frames)
}

export function createPlayer(
  canvas: HTMLCanvasElement,
  runtime: AnimationRuntime,
  character: { scriptId: string; ctor: ClipConstructor; kind: ResourceKind },
) {
  const { scriptId, ctor: Character } = character

  // GBF CreateJS 的 WebGL 分支依赖游戏环境，独立页面使用 2D 渲染器。
  canvas.setAttribute('cjs-context', '2d')
  canvas.setAttribute('cjs-noclip', '')
  canvas.width = canvas.height = stageSize
  const { Stage, Ticker } = runtime.createjs
  const npc = new Character()
  npc.scaleX = npc.scaleY = 0.8
  npc.x = stageSize * 0.5
  npc.y = stageSize * 0.8
  const root = child(npc, scriptId) ?? npc
  const {
    motions: availableMotions,
    moreMotions,
    fallbackSpecial,
    hasMotion,
  } = resolveMotions(character.kind, root, scriptId)
  const stage = new Stage(canvas)
  // 运行时默认把锚点跳转当作离开游戏，会清空所有舞台并停止 Ticker。
  window.removeEventListener('hashchange', stage)

  let clip: MovieClip | undefined
  let effectClip: MovieClip | undefined
  let action: Action = availableMotions[0]
  let index = 0
  let cycles = 0
  let clipTicks = 0

  function startMotion(key: string) {
    const motion = child(root, `${scriptId}_${key}`)
    motion?.gotoAndPlay?.(0)
    root.gotoAndPlay?.(key)
    // 特效触发的角色动作不应改变特效本身的结束判定。
    if (!effectClip) clip = motion
  }

  function startEffect(effect: Effect) {
    if (effectClip) stage.removeChild(effectClip)
    npc.visible = !effect.hideCharacter
    effectClip = new effect.ctor()
    effectClip.scaleX = effectClip.scaleY = 1
    effectClip.x = effectClip.y = 0
    effectClip.loop = false
    if ('framerate' in effectClip) effectClip.framerate = framesPerSecond
    stage.addChild(effectClip)
    effectClip.gotoAndPlay?.(0)
    const root = child(effectClip, effect.key) ?? effectClip
    clip = child(root, `${effect.key}_special`) ?? root
  }

  function play(next: Action) {
    cycles = 0
    clipTicks = 0
    action = next
    if (next.type === 'effect') {
      startEffect(next)
      return
    }
    if (effectClip) stage.removeChild(effectClip)
    effectClip = undefined
    npc.visible = true
    index = 0
    startMotion(next.sequence[0])
  }

  function advance() {
    if (!isFinished(clip, ++clipTicks)) return
    clipTicks = 0
    if (action.type === 'effect') {
      cycles++
      startEffect(action)
      return
    }
    index = (index + 1) % action.sequence.length
    if (index === 0) cycles++
    startMotion(action.sequence[index])
  }

  // 先更新画布、推进动作，再通知录制方，确保最后一帧也能被采集。
  const unbind = bindSpecialMotion(motion => {
    if (hasMotion(motion)) startMotion(motion)
  })
  try {
    stage.addChild(npc)
    stage.update()
    play(action)
    Ticker.setFPS?.(framesPerSecond, true)
    Ticker.addEventListener('tick', stage)
    Ticker.addEventListener('tick', advance)
  } catch (error) {
    dispose()
    throw error
  }

  function onFrame(callback: (cycles: number) => void) {
    const listener = () => callback(cycles)
    Ticker.addEventListener('tick', listener)
    return () => Ticker.removeEventListener('tick', listener)
  }

  function dispose() {
    unbind()
    Ticker.removeEventListener('tick', advance)
    Ticker.removeEventListener('tick', stage)
    window.removeEventListener('unload', stage)
    stage.enableDOMEvents(false)
    stage.removeAllChildren()
    stage.canvas = null
  }

  return { canvas, kind: character.kind, availableMotions, moreMotions, fallbackSpecial, play, onFrame, dispose }
}

export type Player = ReturnType<typeof createPlayer>
