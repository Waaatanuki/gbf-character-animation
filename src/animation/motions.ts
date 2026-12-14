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

type Icon = (typeof character | typeof enemy)[number][2] | 'special'
export type Motion = { type: 'motion'; key: string; label: string; icon: Icon; sequence: string[] }

export function resolveMotions(kind: ResourceKind, root: MovieClip, scriptId: string) {
  const labels = root.timeline?.getLabels?.().map(item => item.label) ?? []
  const hasMotion = (key: string) => (!labels.length || labels.includes(key)) && !!root[`${scriptId}_${key}`]

  const motions: Motion[] = []
  function add(key: string, label: string, icon: Icon) {
    // 角色普攻依次播放已有的连击段，敌人按脚本中的单个攻击动作播放。
    const sequence = (key === 'combo' ? ['attack', 'double', 'triple'] : [key]).filter(hasMotion)
    if (sequence.length) motions.push({ type: 'motion', key, label, icon, sequence })
  }
  for (const [key, label, icon] of kind === 'enemies' ? enemy : character) add(key, label, icon)

  if (kind === 'enemies') {
    for (const key of labels) {
      const special = key.match(/^mortal_([A-Z])$/)
      if (special) add(key, `特殊技 ${special[1]}`, 'special')
    }
  } else if (kind !== 'job') {
    add('dead', '死亡', 'dead')
    for (const key of labels) {
      const skill = key.match(/^ab_motion(?:_(\d+))?$/)
      const win = key.match(/^win_(\d+)$/)
      if (skill) add(key, `技能动作${skill[1] ?? 1}`, 'ability')
      if (win) add(key, `胜利${win[1]}`, 'win')
    }
  }
  if (!motions.length) throw new Error(`脚本 ${scriptId} 没有可播放的本体动作`)
  const fallbackSpecial: Motion | undefined =
    kind !== 'enemies' && hasMotion('mortal_A')
      ? { type: 'motion', key: 'mortal_A', label: '奥义动作', icon: 'special', sequence: ['mortal_A'] }
      : undefined
  return { motions, fallbackSpecial, hasMotion }
}
