<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { useCharacterStage } from '../animation/useCharacterStage'
import GifExportPanel from './GifExportPanel.vue'
import MotionGrid from './MotionGrid.vue'
import StagePreview from './StagePreview.vue'

const props = defineProps<{ characterId: string; version?: string }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const {
  player,
  actions,
  moreActions,
  selected,
  select,
  status,
  errorMessage,
  notice,
  gender,
  isJob,
  resolvedVersion,
  retry,
} = useCharacterStage(canvas, props)
const isExportingGif = shallowRef(false)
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
        <MotionGrid
          :actions="actions"
          :selected="selected"
          :enemy="player?.kind === 'enemies'"
          :disabled="!player || isExportingGif"
          @select="select"
        />
        <details v-if="moreActions.length" class="more">
          <summary>
            更多动作
            <span class="text-sm text-muted tabular-nums">{{ moreActions.length }}</span>
            <span class="i-lucide-chevron-down ml-auto" aria-hidden="true" />
          </summary>
          <MotionGrid extra :actions="moreActions" :selected="selected" :disabled="isExportingGif" @select="select" />
        </details>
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

.more {
  margin-top: 8px;
}

.more summary {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  font-size: 14px;
  font-weight: 500;
  color: var(--accent-strong);
  cursor: pointer;
}

.more summary::-webkit-details-marker {
  display: none;
}

.more[open] .i-lucide-chevron-down {
  transform: rotate(180deg);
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
