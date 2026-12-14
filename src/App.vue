<script setup lang="ts">
import { shallowRef } from 'vue'
import { defaultVersion } from './animation/assets'
import CharacterStage from './components/CharacterStage.vue'
import ThemeModeToggle from './components/ThemeModeToggle.vue'

const defaults = { characterId: '310901', version: defaultVersion }
const characterIdInput = shallowRef(defaults.characterId)
const versionInput = shallowRef(defaults.version)
const activeRequest = shallowRef(defaults)
const characterStageKey = shallowRef(0)
const updatedAt = __RESOURCE_META__.updatedAt
const indexDate = new Date(updatedAt).toLocaleDateString('zh-CN')
const total = Object.values(__RESOURCE_META__.counts)
  .reduce((sum, count) => sum + count, 0)
  .toLocaleString('zh-CN')

function loadResources() {
  const characterId = characterIdInput.value.trim()
  if (!characterId) return
  activeRequest.value = { characterId, version: versionInput.value.trim() }
  characterStageKey.value++
}
</script>

<template>
  <header class="apple-nav-shell">
    <nav class="workspace h-15 flex items-center justify-between">
      <h1 class="flex items-center gap-2.5 text-[17px] font-600 tracking-tight">
        <img src="/favicon.svg" width="32" height="32" alt="" />
        GBF Character Animation
      </h1>
      <div class="flex items-center gap-2 sm:gap-4">
        <a
          href="https://github.com/Waaatanuki/gbf-character-animation"
          target="_blank"
          rel="noreferrer"
          aria-label="查看 GitHub 仓库"
          title="查看 GitHub 仓库"
          class="apple-nav-icon"
        >
          <span class="i-simple-icons-github h-5 w-5" aria-hidden="true" />
        </a>
        <ThemeModeToggle />
      </div>
    </nav>
  </header>

  <main class="workspace">
    <form class="loader-form" @submit.prevent="loadResources">
      <label class="grid min-w-0 gap-2" for="character-id-input">
        <span>角色、皮肤<span class="hidden sm:inline">、主角职业</span>或敌人 ID</span>
        <span class="field">
          <span class="i-lucide-hash" aria-hidden="true" />
          <input
            id="character-id-input"
            v-model="characterIdInput"
            type="text"
            inputmode="numeric"
            required
            placeholder="例如 310901"
          />
        </span>
      </label>
      <label class="grid min-w-0 gap-2" for="version-input">
        <span>资源版本号 <span class="text-xs text-muted font-normal">（可选）</span></span>
        <span class="field">
          <span class="i-lucide-layers" aria-hidden="true" />
          <input
            id="version-input"
            v-model="versionInput"
            type="text"
            inputmode="numeric"
            pattern="\s*[0-9]+\s*"
            title="版本号只能包含数字"
            placeholder="留空自动获取"
          />
        </span>
      </label>
      <button type="submit" class="apple-cta">
        <span class="i-lucide-refresh-cw" aria-hidden="true" />
        加载资源
      </button>
    </form>

    <CharacterStage :key="characterStageKey" v-bind="activeRequest" />
  </main>

  <footer class="workspace py-6 text-center text-xs text-muted">
    <p>索引更新于 <time :datetime="updatedAt">{{ indexDate }}</time> · 收录 {{ total }} 条资源</p>
    <p class="mt-1">Powered by Waaatanuki</p>
  </footer>
</template>

<style scoped>
.workspace {
  width: min(1080px, 100% - 64px);
  margin-inline: auto;
}

.loader-form {
  display: grid;
  grid-template-columns: 1fr 1fr 160px;
  align-items: end;
  gap: 20px;
  margin-block: 32px 24px;
  font-size: 14px;
  font-weight: 500;
}

.field {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 10px;
  height: 46px;
  border: 1px solid var(--line-strong);
  padding-inline: 14px;
  background: var(--surface);
  color: var(--muted);
  border-radius: 11px;
  font-size: 16px;
  font-weight: 400;
}

.field:focus-within {
  border-color: var(--focus);
  box-shadow: 0 0 0 3px var(--selection);
}

.field input {
  width: 0;
  min-width: 0;
  flex: 1;
  color: var(--ink);
  background: transparent;
  outline: none;
  font-variant-numeric: tabular-nums;
}

@media (max-width: 700px) {
  .workspace {
    width: calc(100% - 32px);
  }

  .loader-form {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    margin-block: 20px 16px;
    gap: 12px;
    font-size: 13px;
  }

  .loader-form button {
    grid-column: 1 / -1;
  }

  .field {
    gap: 6px;
    padding-inline: 10px;
  }
}

@media (max-width: 420px) {
  h1 {
    max-width: 160px;
    font-size: 14px;
    line-height: 1.15;
  }
}

@media (max-width: 359px) {
  .field > span {
    display: none;
  }
}
</style>
