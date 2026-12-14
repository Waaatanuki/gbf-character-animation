import resourceMeta from './public/data.meta.json'
import vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'
import { defineConfig, loadEnv } from 'vite-plus'
import { assetProxy, createLocalVersionRoute } from './script/devServer'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const base = env.VITE_APP_BASE || '/'

  return {
    base,
    define: { __RESOURCE_META__: JSON.stringify(resourceMeta) },
    plugins: [createLocalVersionRoute(), vue(), UnoCSS({ inspector: false })],
    server: { proxy: assetProxy },
    lint: {
      ignorePatterns: ['public/**', 'worker/.wrangler/**'],
      options: { typeAware: true, typeCheck: true },
    },
    fmt: {
      ignorePatterns: ['public/**', 'resource/**', 'worker/.wrangler/**', 'DESIGN.md'],
      singleQuote: true,
      semi: false,
      arrowParens: 'avoid',
      printWidth: 120,
    },
  }
})
