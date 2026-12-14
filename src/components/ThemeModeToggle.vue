<script setup lang="ts">
import { computed, onBeforeUnmount, shallowRef, watchEffect } from 'vue'

const modes = [
  { key: 'light', label: '浅色模式', icon: 'i-lucide-sun-medium' },
  { key: 'dark', label: '深色模式', icon: 'i-lucide-moon-star' },
  { key: 'system', label: '跟随系统', icon: 'i-lucide-monitor' },
] as const
type ThemeMode = (typeof modes)[number]['key']

const storageKey = 'gbf-character-animation-theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')
const systemDark = shallowRef(media.matches)
const saved = window.localStorage.getItem(storageKey)
const theme = shallowRef<ThemeMode>(modes.find(mode => mode.key === saved)?.key ?? 'system')
const indicatorStyle = computed(() => ({
  transform: `translateX(${modes.findIndex(mode => mode.key === theme.value) * 2}rem)`,
}))

function updateSystemTheme(event: MediaQueryListEvent) {
  systemDark.value = event.matches
}

media.addEventListener('change', updateSystemTheme)
onBeforeUnmount(() => media.removeEventListener('change', updateSystemTheme))

watchEffect(() => {
  const root = document.documentElement
  const resolved = theme.value === 'system' ? (systemDark.value ? 'dark' : 'light') : theme.value
  root.dataset.themeMode = theme.value
  root.dataset.theme = resolved
  root.style.colorScheme = resolved
})

function selectTheme(mode: ThemeMode) {
  theme.value = mode
  window.localStorage.setItem(storageKey, mode)
}
</script>

<template>
  <div class="theme-toggle-group" role="radiogroup" aria-label="主题模式">
    <span class="theme-toggle-indicator" :style="indicatorStyle" aria-hidden="true" />
    <label
      v-for="mode in modes"
      :key="mode.key"
      :title="mode.label"
      class="theme-toggle-option cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus"
      :class="{ 'theme-toggle-option-active': theme === mode.key }"
    >
      <input
        type="radio"
        name="theme"
        class="sr-only"
        :value="mode.key"
        :checked="theme === mode.key"
        @change="selectTheme(mode.key)"
      />
      <span aria-hidden="true" class="h-3.5 w-3.5" :class="mode.icon" />
      <span class="sr-only">{{ mode.label }}</span>
    </label>
  </div>
</template>
