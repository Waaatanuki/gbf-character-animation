<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { useCharacterStage } from '../animation/useCharacterStage'
import GifExportPanel from './GifExportPanel.vue'
import StagePreview from './StagePreview.vue'

const props = defineProps<{ characterId: string; version?: string }>()
const emit = defineEmits<{ retry: [] }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const { player, actions, selected, select, status, errorMessage } = useCharacterStage(canvas, props)
const isExportingGif = shallowRef(false)
const motionIcons = {
  wait: 'i-lucide-person-standing',
  stbwait: 'i-lucide-wind',
  combo: 'i-lucide-swords',
  ability: 'i-lucide-wand-sparkles',
  down: 'i-lucide-bed',
  win: 'i-lucide-trophy',
}
</script>

<template>
  <div class="studio">
    <StagePreview
      :status="status"
      :error-message="errorMessage"
      :action="selected.label"
      :character-motion="!!player?.scriptId.startsWith('npc_') && selected.type === 'motion'"
      @retry="emit('retry')"
    >
      <canvas ref="canvas" aria-label="动作预览" class="block h-full w-full" />
    </StagePreview>

    <div class="controls">
      <section aria-labelledby="action-title">
        <h2 id="action-title" class="panel-title">选择动作</h2>
        <div class="motions grid grid-cols-3 gap-2.5">
          <button
            v-for="item in actions"
            :key="item.key"
            type="button"
            class="motion"
            :class="{ effect: item.type === 'effect' }"
            :aria-pressed="!!player && selected.key === item.key"
            :disabled="!player || isExportingGif"
            @click="select(item)"
          >
            <span
              class="h-5 w-5"
              :class="item.type === 'effect' ? 'i-lucide-sparkles' : motionIcons[item.key]"
              aria-hidden="true"
            />
            {{ item.label }}
          </button>
        </div>
      </section>

      <GifExportPanel :character-id="characterId" :player="player" :action="selected" @busy="isExportingGif = $event" />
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

/* 为异步加载的奥义预留一行，避免画布和导出按钮跳动。 */
.motions {
  min-height: 200px;
  grid-template-rows: 1fr 1fr;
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
