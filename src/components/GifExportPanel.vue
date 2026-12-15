<script setup lang="ts">
import { computed, shallowRef, watch } from 'vue'
import type { Action, Player } from '../animation/player'
import { qualityOptions } from '../gif/quality'

const props = defineProps<{ characterId: string; player?: Player; action: Action }>()
const emit = defineEmits<{ busy: [value: boolean] }>()
const selectedGifMirror = shallowRef(false)
const recording = shallowRef<AbortController>()
const isExportingGif = computed(() => !!recording.value)
const progress = shallowRef('')
const exportErrorMessage = shallowRef('')
const gifExportQualityOptions = computed(() => qualityOptions(props.player?.canvas.width, props.player?.canvas.height))
const selectedGifQualityIndex = shallowRef(gifExportQualityOptions.value.findIndex(option => option.key === 'balanced'))
const selectedGifQuality = computed(() => gifExportQualityOptions.value[selectedGifQualityIndex.value])

watch(
  () => props.player,
  (_, __, onCleanup) => {
    exportErrorMessage.value = ''
    onCleanup(() => recording.value?.abort())
  },
  { immediate: true },
)

async function exportSelectedGif() {
  const { player, action, characterId } = props
  if (!player || isExportingGif.value) return
  const controller = new AbortController()
  recording.value = controller
  progress.value = '正在准备导出…'
  emit('busy', true)
  exportErrorMessage.value = ''
  try {
    const { exportGif } = await import('../gif/export')
    await exportGif(player, action, {
      characterId,
      quality: selectedGifQuality.value,
      mirrored: selectedGifMirror.value,
      signal: controller.signal,
      onProgress: status => {
        progress.value = status
      },
    })
  } catch (error) {
    if (!controller.signal.aborted)
      exportErrorMessage.value = `GIF 导出失败：${error instanceof Error ? error.message : String(error)}`
  } finally {
    recording.value = undefined
    emit('busy', false)
  }
}
</script>

<template>
  <section aria-labelledby="export-title">
    <h2 id="export-title" class="panel-title">导出 GIF</h2>
    <div class="mb-2 flex items-center justify-between text-sm">
      <span>画质</span>
      <span class="text-[13px] text-muted tabular-nums">
        {{ selectedGifQuality.width }} × {{ selectedGifQuality.height }} · {{ selectedGifQuality.maxColors }} 色
      </span>
    </div>
    <div class="quality" role="radiogroup" aria-label="GIF 导出画质">
      <label v-for="(quality, index) in gifExportQualityOptions" :key="quality.key">
        <input
          v-model="selectedGifQualityIndex"
          type="radio"
          class="sr-only"
          name="gif-quality"
          :value="index"
          :disabled="isExportingGif"
        />
        <span class="fc">{{ quality.label }}</span>
      </label>
    </div>

    <label class="my-4 h-10 flex cursor-pointer items-center justify-between text-sm">
      <span class="flex items-center gap-2">
        <span class="i-lucide-flip-horizontal-2 text-base" aria-hidden="true" />
        镜像导出
      </span>
      <input v-model="selectedGifMirror" type="checkbox" role="switch" class="mirror" :disabled="isExportingGif" />
    </label>

    <div v-if="recording" class="flex items-center justify-between gap-3 text-sm">
      <span role="status">{{ progress }}</span>
      <button type="button" class="h-[46px] shrink-0 rounded-full bg-surfacesoft px-4" @click="recording.abort()">
        取消导出
      </button>
    </div>
    <button v-else type="button" class="apple-cta w-full" :disabled="!player" @click="exportSelectedGif">
      <span class="i-lucide-download shrink-0" aria-hidden="true" />
      <span class="truncate">导出 {{ action.label }} GIF</span>
    </button>
    <p v-if="exportErrorMessage" role="alert" class="mt-4 text-sm text-[var(--error)]">
      {{ exportErrorMessage }}
    </p>
  </section>
</template>

<style scoped>
.quality {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  border-radius: 10px;
  padding: 4px;
  background: var(--surface-soft);
  font-size: 14px;
}

.quality span {
  height: 36px;
  border-radius: 7px;
  color: var(--muted);
  cursor: pointer;
}

.quality input:checked + span {
  color: var(--ink);
  font-weight: 600;
  background: var(--surface);
  box-shadow: 0 1px 5px #0002;
}

.quality input:focus-visible + span {
  outline: 2px solid var(--focus);
}

.quality input:disabled + span {
  cursor: not-allowed;
}

.mirror {
  appearance: none;
  width: 44px;
  height: 26px;
  border-radius: 20px;
  background: var(--line-strong);
  padding: 3px;
  cursor: pointer;
}

.mirror::before {
  content: '';
  display: block;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: white;
  box-shadow: 0 1px 3px #0003;
  transition: transform 160ms;
}

.mirror:checked {
  background: var(--accent);
}

.mirror:checked::before {
  transform: translateX(18px);
}
</style>
