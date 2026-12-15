import { computed, shallowRef, watch, type Ref } from 'vue'
import { loadCharacter, loadEntry, type JobGender } from './assets'
import { createPlayer, type Action, type Player } from './player'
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
  const notice = shallowRef('')
  const effects = shallowRef<Action[]>([])
  const selected = shallowRef<Action>()
  const actions = computed(() => [...(player.value?.availableMotions ?? []), ...effects.value])
  // 独立特效缺失时，本体奥义会提升到常用区，只保留一个入口。
  const moreActions = computed(() => player.value?.moreMotions.filter(item => !effects.value.includes(item)) ?? [])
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
      notice.value = ''
      resolvedVersion.value = ''
      selected.value = undefined
      effects.value = []
      try {
        const [runtime, resource] = await Promise.all([loadRuntime(), loadEntry(id.trim(), signal, currentGender)])
        signal.throwIfAborted()
        isJob.value = resource.kind === 'job'
        const assets = await loadCharacter(runtime, resource, signal, version, message => {
          if (!signal.aborted) notice.value = message
        })
        signal.throwIfAborted()
        const currentPlayer = createPlayer(element, runtime, assets)
        resolvedVersion.value = assets.version
        selected.value = currentPlayer.availableMotions[0]
        player.value = currentPlayer

        // 本体先进入就绪状态，特效缺失或请求失败时仍可预览和导出基础动作。
        for await (const effect of assets.loadEffects()) {
          if (signal.aborted) return
          effects.value = [...effects.value, effect]
        }
        if (!signal.aborted && !effects.value.length && currentPlayer.fallbackSpecial)
          effects.value = [currentPlayer.fallbackSpecial]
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

  return {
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
  }
}
