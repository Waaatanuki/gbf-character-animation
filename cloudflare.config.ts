import { bindings, defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'gbf-character-animation',
    entrypoint: './server/index.ts',
    compatibilityDate: '2026-04-24',
    workersDev: true,
    assets: {
      runWorkerFirst: ['/version', '/js/cjs/*', '/img/cjs/*'],
    },
    observability: { enabled: true },
    env: {
      VERSION_LIMITER: bindings.rateLimit({ namespace: '1001', simple: { limit: 20, period: 60 } }),
      SCRIPT_LIMITER: bindings.rateLimit({ namespace: '1002', simple: { limit: 120, period: 60 } }),
      IMAGE_LIMITER: bindings.rateLimit({ namespace: '1003', simple: { limit: 300, period: 60 } }),
      VERSION_TTL_SECONDS: bindings.text('300'),
      SCRIPT_TTL_SECONDS: bindings.text('2592000'),
      IMAGE_TTL_SECONDS: bindings.text('86400'),
    },
  },
})
