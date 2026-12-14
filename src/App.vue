<script setup lang="ts">
import { shallowRef } from 'vue'
import CharacterStage from './components/CharacterStage.vue'
import ThemeModeToggle from './components/ThemeModeToggle.vue'

const defaultCharacterId = '3710191000'
const defaultVersion = '1796353100'
const characterIdInput = shallowRef(defaultCharacterId)
const versionInput = shallowRef(defaultVersion)
const activeRequest = shallowRef({ characterId: defaultCharacterId, version: defaultVersion })
const characterStageKey = shallowRef(0)

function loadResources() {
  const characterId = characterIdInput.value.trim()
  if (!characterId) return
  activeRequest.value = { characterId, version: versionInput.value.trim() }
  characterStageKey.value += 1
}
</script>

<template>
  <div class="bg-page text-ink min-h-svh">
    <header class="apple-nav-shell">
      <nav
        class="mx-auto h-12 max-w-[980px] flex items-center justify-between px-5 text-[12px] leading-[1.33] tracking-[-0.12px]"
      >
        <a href="#overview" class="font-500 no-underline">GBF Character Animation</a>
        <div class="flex items-center gap-3">
          <a
            href="https://github.com/Waaatanuki/gbf-character-animation"
            target="_blank"
            rel="noreferrer"
            aria-label="查看 GitHub 仓库"
            title="查看 GitHub 仓库"
            class="apple-nav-icon"
          >
            <span class="i-simple-icons-github h-4 w-4" aria-hidden="true" />
            <span class="sr-only">GitHub 仓库</span>
          </a>
          <ThemeModeToggle />
        </div>
      </nav>
    </header>

    <main>
      <section id="overview" class="bg-page px-5 py-12 sm:py-16">
        <div class="mx-auto max-w-[980px]">
          <p class="m-0 apple-kicker text-muted">Overview</p>
          <h1 class="m-0 mt-4 apple-display-section text-ink">预览角色与敌人动作并导出 GIF。</h1>
          <form
            class="mt-8 grid gap-4 apple-card-wide sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end"
            @submit.prevent="loadResources"
          >
            <label class="grid min-w-0 gap-2" for="character-id-input">
              <span class="apple-body-compact text-ink">角色、皮肤或敌人 ID</span>
              <input
                id="character-id-input"
                v-model="characterIdInput"
                type="text"
                inputmode="numeric"
                required
                placeholder="例如 3040638000 或 1200011"
                class="min-w-0 apple-input"
              />
            </label>
            <label class="grid min-w-0 gap-2" for="version-input">
              <span class="apple-body-compact text-ink"
                >资源版本号<span class="apple-caption text-muted">（可选）</span></span
              >
              <input
                id="version-input"
                v-model="versionInput"
                type="text"
                inputmode="numeric"
                pattern="\s*[0-9]+\s*"
                title="版本号只能包含数字"
                placeholder="留空自动获取"
                class="min-w-0 apple-input"
              />
            </label>
            <button type="submit" class="h-12 apple-cta">加载资源</button>
          </form>
        </div>
      </section>

      <section id="studio" class="bg-page pb-12 sm:pb-16">
        <CharacterStage :key="characterStageKey" v-bind="activeRequest" />
      </section>
    </main>

    <footer class="bg-page px-5 pb-8 pt-0">
      <div
        class="mx-auto max-w-[980px] fc gap-2 border-t border-line pt-5 text-[12px] text-muted leading-[1.33] tracking-[-0.12px]"
      >
        <span>Powered by Waaatanuki.</span>
      </div>
    </footer>
  </div>
</template>
