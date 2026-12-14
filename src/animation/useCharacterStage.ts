import { computed, shallowRef, watch, type Ref } from 'vue'
import { loadCharacter } from './assets'
import { createPlayer, motions, type Action, type Player } from './player'
import { loadRuntime } from './runtime'

export function useCharacterStage(
  canvas: Readonly<Ref<HTMLCanvasElement | null>>,
  request: Readonly<{ characterId: string; version?: string }>,
) {
  const player = shallowRef<Player>()
  const errorMessage = shallowRef('')
  const special = shallowRef<Action>()
  const selected = shallowRef<Action>(motions[0])
  const actions = computed(() => (special.value ? [...motions, special.value] : motions))
  const status = computed(() => (errorMessage.value ? 'error' : player.value ? 'ready' : 'loading'))

  watch(
    [canvas, () => request.characterId, () => request.version],
    async ([element, id, version], _, onCleanup) => {
      if (!element) return
      const controller = new AbortController()
      const { signal } = controller
      onCleanup(() => {
        controller.abort()
        player.value?.dispose()
        player.value = undefined
      })

      errorMessage.value = ''
      selected.value = motions[0]
      special.value = undefined
      try {
        const runtime = await loadRuntime()
        signal.throwIfAborted()
        const assets = await loadCharacter(runtime, id.trim(), signal, version)
        signal.throwIfAborted()
        player.value = createPlayer(element, runtime, assets.scriptId)

        // 本体先进入就绪状态，特效缺失或请求失败时仍可预览和导出基础动作。
        const effect = await assets.loadSpecial()
        if (!signal.aborted) special.value = effect
      } catch (error) {
        if (signal.aborted || player.value) return
        errorMessage.value = error instanceof Error ? error.message : String(error)
        controller.abort()
      }
    },
    { immediate: true },
  )

  function select(action: Action) {
    if (!player.value) return
    player.value.play(action)
    selected.value = action
  }

  return { player, actions, selected, select, status, errorMessage }
}
