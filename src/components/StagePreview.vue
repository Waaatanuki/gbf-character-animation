<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef, useTemplateRef } from 'vue'

const props = defineProps<{
  status: 'loading' | 'ready' | 'error'
  errorMessage: string
  action: string
  characterMotion: boolean
}>()
const emit = defineEmits<{ retry: [] }>()
const backgrounds = [
  { label: '深色背景', color: '#242528' },
  { label: '灰色背景', color: '#85878c' },
  { label: '白色背景', color: '#fff' },
]
const background = shallowRef(backgrounds[0])
const viewport = useTemplateRef('viewport')
const fullscreenSupported = document.fullscreenEnabled
const fullscreen = shallowRef(false)
// 角色与全画幅特效分别保留缩放比例，预览层的变换不写入 GIF。
const characterZoom = shallowRef(100)
const sceneZoom = shallowRef(100)
const zoom = computed({
  get: () => (props.characterMotion ? characterZoom.value : sceneZoom.value),
  set: value => {
    if (props.characterMotion) characterZoom.value = value
    else sceneZoom.value = value
  },
})
const zoomLabel = computed(() => `缩放 ${zoom.value}%，点击恢复 100%`)

function syncFullscreen() {
  fullscreen.value = document.fullscreenElement === viewport.value
}

onMounted(() => document.addEventListener('fullscreenchange', syncFullscreen))
onUnmounted(() => document.removeEventListener('fullscreenchange', syncFullscreen))

async function toggleFullscreen() {
  if (fullscreen.value) await document.exitFullscreen()
  else await viewport.value?.requestFullscreen()
}
</script>

<template>
  <section ref="viewport" class="viewport" aria-label="动画预览" :style="{ backgroundColor: background.color }">
    <div class="frame" :class="{ invisible: status !== 'ready' }">
      <div
        class="picture"
        :style="{ transform: `scale(${zoom / 100})`, transformOrigin: characterMotion ? '50% 95%' : 'center' }"
      >
        <slot />
      </div>
    </div>
    <div v-if="status !== 'ready'" class="overlay">
      <div v-if="status === 'loading'" role="status" class="grid justify-items-center gap-3">
        <span aria-hidden="true" class="i-lucide-loader-circle h-7 w-7 animate-spin" />
        正在加载资源…
      </div>
      <div v-else role="alert" class="grid max-w-sm justify-items-center gap-3">
        <span class="i-lucide-cloud-off h-8 w-8" aria-hidden="true" />
        <strong class="text-base">资源加载失败</strong>
        <p class="text-white/80">{{ errorMessage }}</p>
        <button type="button" class="mt-1 rounded-full bg-white/15 px-5 py-3" @click="emit('retry')">重新加载</button>
      </div>
    </div>
    <template v-else>
      <div class="tools">
        <span class="glass min-w-0 flex items-center gap-2 px-3 text-[13px]" role="status">
          <span class="h-2 w-2 shrink-0 rounded-full bg-[#4cd964]" aria-hidden="true" />
          <span class="truncate" :title="action">{{ action }}</span>
        </span>
        <button
          v-if="fullscreenSupported"
          type="button"
          class="glass icon-button"
          :title="fullscreen ? '退出全屏' : '全屏预览'"
          :aria-label="fullscreen ? '退出全屏' : '全屏预览'"
          @click="toggleFullscreen"
        >
          <span :class="fullscreen ? 'i-lucide-minimize' : 'i-lucide-maximize'" aria-hidden="true" />
        </button>
      </div>
      <div class="tools">
        <div class="glass flex px-1" role="group" aria-label="预览背景">
          <button
            v-for="option in backgrounds"
            :key="option.label"
            type="button"
            class="swatch fc"
            :aria-label="option.label"
            :title="option.label"
            :aria-pressed="option === background"
            @click="background = option"
          >
            <span class="block h-4 w-4 rounded-full" :style="{ backgroundColor: option.color }" />
          </button>
        </div>
        <div class="glass flex" role="group" aria-label="预览缩放">
          <button
            type="button"
            class="icon-button"
            title="缩小"
            aria-label="缩小"
            :disabled="zoom <= 100"
            @click="zoom -= 25"
          >
            <span class="i-lucide-minus" aria-hidden="true" />
          </button>
          <button
            class="w-12 text-[13px] tabular-nums"
            type="button"
            :title="zoomLabel"
            :aria-label="zoomLabel"
            @click="zoom = 100"
          >
            {{ zoom }}%
          </button>
          <button
            type="button"
            class="icon-button"
            title="放大"
            aria-label="放大"
            :disabled="zoom >= 250"
            @click="zoom += 25"
          >
            <span class="i-lucide-plus" aria-hidden="true" />
          </button>
        </div>
      </div>
    </template>
  </section>
</template>

<style scoped>
.viewport {
  position: relative;
  overflow: hidden;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  border-radius: 12px;
  padding: 16px;
  color: white;
}

.frame,
.overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
}

.frame {
  container-type: size;
  z-index: -1;
}

.picture {
  width: min(100cqw, 100cqh);
  aspect-ratio: 1;
}

.overlay {
  padding: 20px;
  font-size: 14px;
  text-align: center;
  overflow-wrap: anywhere;
}

.tools {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.glass {
  height: 38px;
  background: rgba(50, 51, 55, 0.88);
  backdrop-filter: blur(12px);
  border-radius: 100px;
}

.icon-button {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  border-radius: 50%;
  width: 38px;
  font-size: 16px;
}

.icon-button:enabled:hover,
.swatch:enabled:hover {
  background-color: #48494e;
}

.swatch {
  width: 34px;
  border-radius: 50%;
}

.swatch span {
  box-shadow: inset 0 0 0 1px #ffffff4d;
}

.swatch[aria-pressed='true'] span {
  outline: 2px solid white;
  outline-offset: 2px;
}

@media (max-width: 800px) {
  .viewport:not(:fullscreen) {
    height: min(100vw - 32px, 480px);
    padding: 12px;
  }
}

@media (pointer: coarse) {
  .glass {
    height: 44px;
  }
  .icon-button {
    width: 44px;
  }
  .swatch {
    width: 36px;
  }
}
</style>
