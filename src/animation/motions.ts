import type { Manifest } from '../../types/manifest'
import type { MovieClip } from './runtime'

export type ResourceKind = keyof Manifest

const character = [
  ['wait', '待机1', 'wait'],
  ['stbwait', '待机2', 'stbwait'],
  ['combo', '普攻', 'attack'],
  ['ability', '技能', 'ability'],
  ['down', '倒地', 'down'],
  ['win', '胜利', 'win'],
  ['setup', '登场', 'setup'],
  ['summon', '召唤', 'summon'],
  ['damage', '受击', 'damage'],
] as const

const enemy = [
  ['wait', '待机1', 'wait'],
  ['wait_2', '待机2', 'wait'],
  ['wait_3', '待机3', 'wait'],
  ['setin', '登场1', 'setup'],
  ['setin_2', '登场2', 'setup'],
  ['setin_3', '登场3', 'setup'],
  ['attack', '普攻', 'attack'],
  ['damage', '受击', 'damage'],
  ['dead', '死亡', 'dead'],
  ['form_change', '形态切换', 'change'],
] as const

const fragments = {
  attack: ['单次攻击', 'attack'],
  double: ['二连击', 'attack'],
  triple: ['三连击', 'attack'],
  short_attack: ['短攻击', 'attack'],
  dead: ['死亡', 'dead'],
  chara_in: ['换入', 'setup'],
  chara_out: ['换出', 'exit'],
  charge: ['蓄力', 'charge'],
  change: ['形态切换', 'change'],
  vs_motion: ['VS 动作', 'attack'],
  ab_motion: ['技能动作', 'ability'],
  win: ['胜利', 'win'],
  wait: ['待机', 'wait'],
  setin: ['登场', 'setup'],
} as const

type Icon =
  | (typeof character | typeof enemy)[number][2]
  | (typeof fragments)[keyof typeof fragments][1]
  | 'special'
  | 'play'
export type Motion = {
  type: 'motion'
  key: string
  label: string
  icon: Icon
  sequence: string[]
  variants?: Motion[]
}

function describe(key: string, isEnemy: boolean): [string, Icon] {
  const special = key.match(/^mortal_([A-Z])(?:_(\d+|skip))?$/)
  if (special) {
    const [, letter, part] = special
    const suffix = part === 'skip' ? ' 跳过' : part ? `-${part}` : ''
    return [`${isEnemy ? '特殊技' : '奥义'} ${letter}${suffix}`, 'special']
  }
  const numbered = key.match(/^(.+)_(\d+)$/)
  const base = numbered?.[1] ?? key
  if (!Object.hasOwn(fragments, base)) return [key, 'play']
  const [label, icon] = fragments[base as keyof typeof fragments]
  return [label + (numbered?.[2] ?? (base === 'ab_motion' ? '1' : '')), icon]
}

function fragment(key: string, isEnemy: boolean): Motion {
  const [label, icon] = describe(key, isEnemy)
  return { type: 'motion', key, label, icon, sequence: [key] }
}

// 仅合并明确的奥义分段。未带序号的本体是独立动作，不能再拼到分段前面。
function groupSpecial(base: string, parts: Motion[], isEnemy: boolean, hasBase: boolean): Motion {
  const motion = fragment(base, isEnemy)
  const sequence = parts.map(part => part.key)
  if (!hasBase) return { ...motion, sequence, variants: parts }
  const combo = { ...motion, key: sequence.join('+'), label: motion.label + ' 连播', sequence }
  return { ...motion, variants: [combo, ...parts] }
}

export function resolveMotions(kind: ResourceKind, root: MovieClip, scriptId: string) {
  const isEnemy = kind === 'enemies'
  const prefix = `${scriptId}_`
  const labels = root.timeline?.getLabels?.().map(item => item.label)
  // 旧脚本可能没有标签列表，此时从本体的同名前缀子片段中查找。
  const keys = labels?.length
    ? labels
    : Object.keys(root)
        .filter(key => key.startsWith(prefix))
        .map(key => key.slice(prefix.length))
  const playable = new Set(
    keys.filter(key => {
      const clip = root[prefix + key] as MovieClip | undefined
      return key && key !== 'hide' && typeof clip?.gotoAndPlay === 'function'
    }),
  )
  const hasMotion = (key: string) => playable.has(key)
  const motions: Motion[] = []
  const moreMotions: Motion[] = []
  const remaining = new Set(playable)
  for (const [key, label, icon] of isEnemy ? enemy : character) {
    const sequence = (key === 'combo' ? ['attack', 'double', 'triple'] : [key]).filter(hasMotion)
    if (!sequence.length) continue
    for (const part of sequence) remaining.delete(part)
    const variants = sequence.length > 1 ? sequence.map(part => fragment(part, isEnemy)) : undefined
    motions.push({ type: 'motion', key, label, icon, sequence, variants })
  }

  // 先收集分段，脚本标签的顺序不一定是播放顺序。
  const groups = new Map<string, Motion>()
  for (const key of playable) {
    const base = key.match(/^(mortal_[A-Z])_1$/)?.[1]
    if (!base || !remaining.has(base + '_2')) continue
    const parts: Motion[] = []
    for (let i = 1; remaining.has(`${base}_${i}`); i++) {
      const part = `${base}_${i}`
      parts.push(fragment(part, isEnemy))
      remaining.delete(part)
    }
    groups.set(base, groupSpecial(base, parts, isEnemy, hasMotion(base)))
    remaining.add(base)
  }
  for (const key of remaining) {
    const motion = groups.get(key) ?? fragment(key, isEnemy)
    const primary = isEnemy ? /^mortal_[A-Z]$/.test(key) : kind !== 'job' && key === 'dead'
    const group = primary ? motions : moreMotions
    group.push(motion)
  }
  moreMotions.sort((a, b) => Number(a.icon === 'special') - Number(b.icon === 'special'))
  if (!motions.length) {
    const first = moreMotions.shift()
    if (!first) throw new Error(`脚本 ${scriptId} 没有可播放的本体动作`)
    motions.push(first)
  }
  const fallbackSpecial = !isEnemy ? moreMotions.find(item => item.key === 'mortal_A') : undefined
  return { motions, moreMotions, fallbackSpecial, hasMotion }
}
