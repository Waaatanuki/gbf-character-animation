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
  <div class="flex flex-col gap-4">
    <p class="m-0 mt-2 apple-body-compact text-ink">导出选项</p>

    <div>
      <div
        class="mt-2 flex items-center justify-between gap-3 text-[12px] text-muted leading-[1.33] tracking-[-0.12px]"
      >
        <span class="text-ink font-600">{{ selectedGifQuality.label }}</span>
        <span
          >{{ selectedGifQuality.width }}×{{ selectedGifQuality.height }} · {{ selectedGifQuality.maxColors }} 色</span
        >
      </div>
      <input
        v-model.number="selectedGifQualityIndex"
        type="range"
        aria-label="GIF 导出画质"
        min="0"
        :max="gifExportQualityOptions.length - 1"
        step="1"
        class="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-surfacesoft accent-accent disabled:cursor-not-allowed disabled:opacity-50"
        :disabled="isExportingGif"
      />
      <div class="mt-2 flex justify-between gap-2 text-[11px] text-muted leading-[1.33] tracking-[-0.12px]">
        <button
          v-for="(quality, index) in gifExportQualityOptions"
          :key="quality.key"
          type="button"
          class="rounded-[10px] py-1 text-center"
          :class="selectedGifQuality.key === quality.key ? 'text-accent font-600' : ''"
          :disabled="isExportingGif"
          @click="selectedGifQualityIndex = index"
        >
          {{ quality.label }}
        </button>
      </div>
    </div>

    <label
      class="flex items-center justify-between gap-4 rounded-[16px] bg-surfacesoft px-4 py-3 text-[13px] text-ink leading-[1.4] tracking-[-0.18px]"
    >
      <span class="font-600">镜像导出</span>
      <input
        v-model="selectedGifMirror"
        type="checkbox"
        class="h-4 w-4 cursor-pointer accent-accent disabled:cursor-not-allowed disabled:opacity-50"
        :disabled="isExportingGif"
      />
    </label>

    <div v-if="recording" class="flex items-center justify-between gap-3">
      <span class="apple-caption text-ink">{{ progress }}</span>
      <button type="button" class="apple-filter-button shrink-0" @click="recording.abort()">取消导出</button>
    </div>
    <button
      v-else
      type="button"
      class="apple-cta w-full shrink-0 sm:w-auto"
      :disabled="!player"
      @click="exportSelectedGif"
    >
      导出 {{ action.label }} GIF
    </button>
  </div>

  <p
    v-if="exportErrorMessage"
    role="alert"
    class="m-0 mt-4 text-[12px] text-[#d70015] leading-[1.33] tracking-[-0.12px]"
  >
    {{ exportErrorMessage }}
  </p>
</template>
