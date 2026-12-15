<script setup lang="ts">
import { computed } from 'vue'
import type { Motion } from '../animation/motions'
import type { Action } from '../animation/player'

const props = defineProps<{
  actions: Action[]
  selected?: Action
  disabled: boolean
  extra?: boolean
  enemy?: boolean
}>()
const emit = defineEmits<{ select: [action: Action] }>()

const group = computed(() => {
  const selected = props.selected
  if (selected?.type !== 'motion') return
  return props.actions.find(
    (item): item is Motion =>
      item.type === 'motion' && !!item.variants && (item === selected || item.variants.includes(selected)),
  )
})

function variantLabel(item: Motion) {
  if (item.sequence.length > 1) return '连播'
  if (item === group.value) return '本体'
  const part = item.key.match(/^mortal_[A-Z]_(\d+)$/)
  return part ? `第${part[1]}段` : item.label
}

const motionIcons = {
  exit: 'i-lucide-log-out',
  charge: 'i-lucide-zap',
  play: 'i-lucide-play',
  wait: 'i-lucide-person-standing',
  stbwait: 'i-lucide-wind',
  attack: 'i-lucide-swords',
  dead: 'i-lucide-skull',
  change: 'i-lucide-refresh-cw',
  special: 'i-lucide-sparkles',
  ability: 'i-lucide-wand-sparkles',
  down: 'i-lucide-bed',
  win: 'i-lucide-trophy',
  setup: 'i-lucide-log-in',
  summon: 'i-lucide-orbit',
  damage: 'i-lucide-shield',
}
</script>

<template>
  <div class="motions grid grid-cols-3 gap-2.5" :class="{ extra, compact: extra || actions.length > 7 }">
    <button
      v-for="item in actions"
      :key="item.type + item.key"
      :title="item.type === 'motion' ? item.sequence.join(' → ') : item.key"
      type="button"
      class="motion"
      :class="{ effect: !extra && !enemy && (item.type === 'effect' || item.key === 'mortal_A') }"
      :aria-pressed="selected === item || group === item"
      :disabled="disabled"
      @click="emit('select', item)"
    >
      <span
        class="h-5 w-5 shrink-0"
        :class="item.type === 'effect' ? 'i-lucide-sparkles' : motionIcons[item.icon]"
        aria-hidden="true"
      />
      {{ item.label }}
      <span v-if="item.type === 'motion' && item.variants" class="i-lucide-layers layers" aria-hidden="true" />
    </button>
  </div>
  <div v-if="group?.variants" class="variants" role="group" :aria-label="group.label + '分段'">
    <button
      v-for="item in [group, ...group.variants]"
      :key="item.key"
      type="button"
      :title="item.sequence.join(' → ')"
      :aria-pressed="selected === item"
      :disabled="disabled"
      @click="emit('select', item)"
    >
      {{ variantLabel(item) }}
    </button>
  </div>
</template>

<style scoped>
/* 按动作数量收紧布局，为异步加载的特效预留位置。 */
.motions {
  min-height: 200px;
  align-content: start;
}

.motion {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 6px;
  min-height: 68px;
  background: var(--surface-soft);
  border-radius: 10px;
  font-size: 14px;
  font-weight: 500;
  padding: 4px;
  overflow-wrap: anywhere;
}

.motion .layers {
  position: absolute;
  right: 4px;
  top: 4px;
  width: 11px;
  height: 11px;
  opacity: 0.7;
}

.variants {
  display: flex;
  flex-wrap: wrap;
  margin-top: 10px;
  padding: 3px;
  border-radius: 10px;
  background: var(--surface-soft);
}

.variants button {
  flex: 1 0 auto;
  min-height: 36px;
  padding: 4px;
  border-radius: 7px;
  font-size: 13px;
}

.variants button[aria-pressed='true'] {
  background: var(--surface);
  color: var(--accent-strong);
  box-shadow: 0 1px 5px #0002;
}

.motions.compact {
  min-height: 206px;
}

.compact .motion {
  flex-direction: row;
  min-height: 44px;
  gap: 4px;
  font-size: 13px;
}

.compact .motion span:first-child {
  width: 17px;
  height: 17px;
}

.motion.effect {
  grid-column: 1 / -1;
  flex-direction: row;
  min-height: 44px;
}

.motion[aria-pressed='false']:hover:enabled {
  background: var(--line);
}

.motion[aria-pressed='true'] {
  color: var(--accent-strong);
  background: var(--selection);
  box-shadow: inset 0 0 0 1.5px var(--focus);
}

.motions.extra {
  min-height: 0;
  max-height: 206px;
  overflow-y: auto;
}

.extra .motion:focus-visible {
  outline-offset: -3px;
}

@media (max-width: 960px) {
  .compact .motion {
    font-size: 12px;
  }
}

@media (max-width: 359px) {
  .compact .motion {
    gap: 2px;
    padding-inline: 1px;
  }

  .compact .motion span:first-child {
    width: 14px;
    height: 14px;
  }
}
</style>
