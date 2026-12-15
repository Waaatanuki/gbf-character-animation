<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { useCharacterStage } from '../animation/useCharacterStage'
import GifExportPanel from './GifExportPanel.vue'
import StagePreview from './StagePreview.vue'

const props = defineProps<{ characterId: string; version?: string }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const { player, actions, selected, select, status, errorMessage, notice, gender, isJob, resolvedVersion, retry } =
  useCharacterStage(canvas, props)
const isExportingGif = shallowRef(false)
const motionIcons = {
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
  <div class="studio">
    <StagePreview
      :status="status"
      :error-message="errorMessage"
      :action="selected?.label ?? ''"
      :character-motion="player?.kind !== 'enemies' && selected?.type === 'motion'"
      @retry="retry"
    >
      <canvas ref="canvas" aria-label="动作预览" class="block h-full w-full" />
    </StagePreview>

    <div class="controls">
      <section aria-labelledby="action-title">
        <div class="mb-4 flex items-center justify-between">
          <h2 id="action-title" class="text-lg font-600 leading-tight tracking-tight">选择动作</h2>
          <div v-if="isJob" role="radiogroup" aria-label="主角性别" class="gender">
            <label v-for="(label, index) in ['男主角', '女主角']" :key="label">
              <input
                v-model="gender"
                class="sr-only"
                type="radio"
                name="gender"
                :value="index"
                :disabled="isExportingGif"
              />
              <span>{{ label }}</span>
            </label>
          </div>
        </div>
        <div class="motions grid grid-cols-3 gap-2.5" :class="{ compact: actions.length > 7 }">
          <button
            v-for="item in actions"
            :key="item.key"
            type="button"
            class="motion"
            :class="{ effect: player?.kind !== 'enemies' && (item.type === 'effect' || item.key === 'mortal_A') }"
            :aria-pressed="selected?.key === item.key"
            :disabled="!player || isExportingGif"
            @click="select(item)"
          >
            <span
              class="h-5 w-5"
              :class="item.type === 'effect' ? 'i-lucide-sparkles' : motionIcons[item.icon]"
              aria-hidden="true"
            />
            {{ item.label }}
          </button>
        </div>
      </section>

      <p v-if="!version && resolvedVersion" class="mt-3 text-xs text-muted">当前资源版本 {{ resolvedVersion }}</p>
      <p v-if="notice && status === 'ready'" role="status" class="mt-3 text-sm text-muted">{{ notice }}</p>
      <GifExportPanel
        v-if="selected"
        :character-id="isJob ? characterId + (gender === 0 ? '_male' : '_female') : characterId"
        :player="player"
        :action="selected"
        @busy="isExportingGif = $event"
      />
    </div>
  </div>
</template>

<style scoped>
.studio {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 372px;
  gap: 24px;
}

.controls {
  background: var(--surface);
  padding: 24px;
  border-radius: 12px;
  box-shadow: var(--shadow);
}

.controls > section:first-child {
  padding-bottom: 24px;
  margin-bottom: 24px;
  border-bottom: 1px solid var(--line);
}

.gender {
  display: flex;
  padding: 3px;
  border-radius: 10px;
  background: var(--surface-soft);
  font-size: 14px;
}

.gender span {
  display: block;
  padding: 7px 12px;
  border-radius: 7px;
  cursor: pointer;
}

.gender input:checked + span {
  background: var(--surface);
  color: var(--accent-strong);
  box-shadow: 0 1px 5px #0002;
}

.gender input:focus-visible + span {
  outline: 2px solid var(--focus);
}

.gender input:disabled + span {
  cursor: not-allowed;
  opacity: 0.55;
}

/* 按动作数量收紧布局，为异步加载的特效预留位置。 */
.motions {
  min-height: 200px;
  align-content: start;
}

.motion {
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

.compact .motion span {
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

@media (max-width: 960px) {
  .studio {
    grid-template-columns: minmax(0, 1fr) 320px;
    gap: 16px;
  }

  .compact .motion {
    font-size: 12px;
  }

  .controls {
    padding: 18px;
  }
}

@media (max-width: 800px) {
  .studio {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
