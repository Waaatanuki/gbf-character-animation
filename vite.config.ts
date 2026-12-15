import { cloudflare } from '@cloudflare/vite-plugin'
import vue from '@vitejs/plugin-vue'
import UnoCSS from 'unocss/vite'
import { defineConfig, type UserConfig } from 'vite-plus'
import resourceMeta from './public/data.meta.json'

export default defineConfig<UserConfig>({
  server: { cors: false },
  define: { __RESOURCE_META__: JSON.stringify(resourceMeta) },
  plugins: [cloudflare({ viteEnvironment: { name: 'worker' } }), vue(), UnoCSS({ inspector: false })],
  lint: {
    ignorePatterns: ['public/**', '.cloudflare/**'],
    options: { typeAware: true, typeCheck: true },
  },
  fmt: {
    ignorePatterns: ['public/**', '.cloudflare/**', 'DESIGN.md'],
    singleQuote: true,
    semi: false,
    arrowParens: 'avoid',
    printWidth: 120,
  },
})
