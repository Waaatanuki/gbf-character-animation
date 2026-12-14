<script setup lang="ts">
import { shallowRef, useTemplateRef } from 'vue'
import { useCharacterStage } from '../animation/useCharacterStage'
import GifExportPanel from './GifExportPanel.vue'

const props = defineProps<{ characterId: string }>()
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const { player, actions, selected, select, status, errorMessage } = useCharacterStage(canvas, () => props.characterId)
const isExportingGif = shallowRef(false)
const statusLabels = { ready: '就绪', loading: '加载中', error: '失败' }
const statusColors = { ready: 'bg-[#30d158]', loading: 'animate-pulse bg-[#ffd60a]', error: 'bg-[#ff453a]' }
</script>

<template>
  <div class="mx-auto max-w-[980px] w-full px-5 sm:px-8">
    <section class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
      <div class="apple-stage-shell">
        <div class="relative mx-auto aspect-square max-w-[600px] w-full">
          <canvas
            ref="canvas"
            aria-label="动作预览"
            class="relative z-[1] block h-full w-full drop-shadow-[0_18px_48px_rgba(0,0,0,0.48)]"
          />
          <div
            v-if="status !== 'ready'"
            class="absolute inset-0 z-[2] flex flex-col items-center justify-center gap-3 rounded-[20px] bg-[rgba(0,0,0,0.72)] px-5 text-center text-[14px] text-white leading-[1.43] tracking-[-0.224px]"
          >
            <template v-if="status === 'loading'">
              <span class="h-8 w-8 animate-spin border-2 border-white/20 border-t-white rounded-full border-solid" />
              <span>资源加载中…</span>
            </template>
            <template v-else>
              <span class="h-9 w-9 fc rounded-full bg-white/10 text-[17px] text-white font-600">!</span>
              <span class="max-w-[240px] text-white/72">{{ errorMessage }}</span>
            </template>
          </div>
        </div>
      </div>

      <div class="apple-panel">
        <div class="flex flex-col gap-4">
          <div>
            <div class="flex items-center justify-between">
              <p class="m-0 mt-2 apple-body-compact text-ink">动作预览</p>
              <span class="apple-dark-chip-status" role="status">
                <i class="h-2 w-2 rounded-full" :class="statusColors[status]" />
                {{ statusLabels[status] }}
              </span>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <button
              v-for="item in actions"
              :key="item.key"
              type="button"
              class="apple-filter-button"
              :aria-pressed="!!player && selected.key === item.key"
              :class="[
                player && selected.key === item.key ? '!bg-accent !text-white hover:!bg-[#0077ed]' : '',
                item.type === 'effect' ? 'col-span-2 sm:col-span-3' : '',
              ]"
              :disabled="!player || isExportingGif"
              @click="select(item)"
            >
              {{ item.label }}
            </button>
          </div>
        </div>

        <div class="my-6 h-px bg-line/70" />

        <GifExportPanel
          :character-id="characterId"
          :player="player"
          :action="selected"
          @busy="isExportingGif = $event"
        />
      </div>
    </section>
  </div>
</template>
