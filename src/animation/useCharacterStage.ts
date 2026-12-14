import { computed, shallowRef, watch, type Ref } from 'vue'
import { loadCharacter, loadEntry, type JobGender } from './assets'
import { createPlayer, motions, type Action, type Player } from './player'
import { loadRuntime } from './runtime'

export function useCharacterStage(
  canvas: Readonly<Ref<HTMLCanvasElement | null>>,
  request: Readonly<{ characterId: string; version?: string }>,
) {
  const gender = shallowRef<JobGender>(0)
  const isJob = shallowRef(false)
  const reloadKey = shallowRef(0)
  const player = shallowRef<Player>()
  const resolvedVersion = shallowRef('')
  const errorMessage = shallowRef('')
  const special = shallowRef<Action>()
  const selected = shallowRef<Action>(motions[0])
  const actions = computed(() => {
    const available = player.value?.availableMotions ?? motions
    return special.value ? [...available, special.value] : available
  })
  const status = computed(() => (errorMessage.value ? 'error' : player.value ? 'ready' : 'loading'))

  watch(
    [canvas, () => request.characterId, () => request.version, gender, reloadKey],
    async ([element, id, version, currentGender], _, onCleanup) => {
      if (!element) return
      const controller = new AbortController()
      const { signal } = controller
      onCleanup(() => {
        controller.abort()
        player.value?.dispose()
        player.value = undefined
      })

      errorMessage.value = ''
      resolvedVersion.value = ''
      selected.value = motions[0]
      special.value = undefined
      try {
        const [runtime, resource] = await Promise.all([loadRuntime(), loadEntry(id.trim(), signal, currentGender)])
        signal.throwIfAborted()
        isJob.value = resource.isJob
        const assets = await loadCharacter(runtime, resource, signal, version)
        signal.throwIfAborted()
        const currentPlayer = createPlayer(element, runtime, assets)
        resolvedVersion.value = assets.version
        player.value = currentPlayer

        // 本体先进入就绪状态，特效缺失或请求失败时仍可预览和导出基础动作。
        const effect = await assets.loadSpecial().catch(() => undefined)
        if (!signal.aborted) special.value = effect ?? currentPlayer.fallbackSpecial
      } catch (error) {
        if (signal.aborted) return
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

  function retry() {
    reloadKey.value++
  }

  return { player, actions, selected, select, status, errorMessage, gender, isJob, resolvedVersion, retry }
}
