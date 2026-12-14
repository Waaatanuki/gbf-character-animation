import { bindSpecialMotion, type AnimationRuntime, type MovieClip } from './runtime'

export const stageSize = 640
export const framesPerSecond = 30

export const motions = [
  { key: 'wait', label: '待机1', type: 'motion' },
  { key: 'stbwait', label: '待机2', type: 'motion' },
  { key: 'combo', label: '普攻', type: 'motion' },
  { key: 'ability', label: '技能', type: 'motion' },
  { key: 'down', label: '倒地', type: 'motion' },
  { key: 'win', label: '胜利', type: 'motion' },
] as const

type Motion = (typeof motions)[number]
type Effect = { type: 'effect'; key: string; label: string; hideCharacter: boolean }
export type Action = Motion | Effect

function child(clip: MovieClip, key: string) {
  return clip[key] as MovieClip | undefined
}

function isFinished(clip: MovieClip | undefined) {
  const frames = clip?.totalFrames ?? clip?.timeline?.duration ?? 0
  return clip && frames > 0 && clip.currentFrame >= frames - 1
}

export function createPlayer(canvas: HTMLCanvasElement, runtime: AnimationRuntime, scriptId: string) {
  const Character = runtime.lib[scriptId]
  if (!Character) throw new Error('未找到角色构造函数')

  // GBF CreateJS 的 WebGL 分支依赖游戏环境，独立页面使用 2D 渲染器。
  canvas.setAttribute('cjs-context', '2d')
  canvas.setAttribute('cjs-noclip', '')
  canvas.width = canvas.height = stageSize
  const { Stage, Ticker } = runtime.createjs
  const stage = new Stage(canvas)
  const npc = new Character()
  npc.scaleX = npc.scaleY = 0.8
  npc.x = stageSize * 0.5
  npc.y = stageSize * 0.8
  stage.addChild(npc)
  const root = child(npc, scriptId) ?? npc
  stage.update()

  let clip: MovieClip | undefined
  let effectClip: MovieClip | undefined
  let action: Action = motions[0]
  let sequence: string[] = []
  let index = 0
  let cycles = 0

  function startMotion(key: string) {
    const motion = child(root, `${scriptId}_${key}`)
    motion?.gotoAndPlay?.(0)
    root.gotoAndPlay?.(key)
    // 特效触发的角色动作不应改变特效本身的结束判定。
    if (!effectClip) clip = motion
  }

  function startEffect(effect: Effect) {
    const EffectClip = runtime.lib[effect.key]
    if (!EffectClip) throw new Error('未找到特效构造函数')
    if (effectClip) stage.removeChild(effectClip)
    npc.visible = !effect.hideCharacter
    effectClip = new EffectClip()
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
    action = next
    if (next.type === 'effect') {
      startEffect(next)
      return
    }
    if (effectClip) stage.removeChild(effectClip)
    effectClip = undefined
    npc.visible = true
    sequence = next.key === 'combo' ? ['attack', 'double', 'triple'] : [next.key]
    index = 0
    startMotion(sequence[index])
  }

  function advance() {
    if (!isFinished(clip)) return
    if (action.type === 'effect') {
      cycles++
      startEffect(action)
      return
    }
    index = (index + 1) % sequence.length
    if (index === 0) cycles++
    startMotion(sequence[index])
  }

  // 先更新画布、推进动作，再通知录制方，确保最后一帧也能被采集。
  play(action)
  const unbind = bindSpecialMotion(() => startMotion('mortal_A'))
  Ticker.setFPS?.(framesPerSecond, true)
  Ticker.addEventListener('tick', stage)
  Ticker.addEventListener('tick', advance)

  function onFrame(callback: (cycles: number) => void) {
    const listener = () => callback(cycles)
    Ticker.addEventListener('tick', listener)
    return () => Ticker.removeEventListener('tick', listener)
  }

  function dispose() {
    unbind()
    Ticker.removeEventListener('tick', advance)
    Ticker.removeEventListener('tick', stage)
    stage.removeAllChildren()
  }

  return { canvas, play, onFrame, dispose }
}

export type Player = ReturnType<typeof createPlayer>
