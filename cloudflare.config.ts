import { bindings, defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'gbf-character-animation-proxy',
    entrypoint: './server/index.ts',
    compatibilityDate: '2026-04-24',
    workersDev: true,
    assets: {
      runWorkerFirst: ['/health', '/version', '/js/cjs/*', '/img/cjs/*'],
    },
    observability: { enabled: true },
    env: {
      VERSION_TTL_SECONDS: bindings.text('300'),
      SCRIPT_TTL_SECONDS: bindings.text('2592000'),
      IMAGE_TTL_SECONDS: bindings.text('86400'),
    },
  },
})
