import {
  defineConfig,
  presetAttributify,
  presetIcons,
  presetWind3,
  transformerDirectives,
  transformerVariantGroup,
} from 'unocss'

export default defineConfig({
  shortcuts: [
    ['fc', 'flex items-center justify-center'],
    ['apple-nav', 'bg-[rgba(0,0,0,0.8)] text-white backdrop-blur-[20px] backdrop-saturate-[180%]'],
    ['apple-nav-shell', 'sticky top-0 z-50 border-b border-white/10 apple-nav'],
    [
      'apple-nav-icon',
      'fc h-7 w-7 rounded-full text-white/76 no-underline transition-colors duration-200 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
    ],
    [
      'apple-cta',
      'fc h-[46px] gap-2 rounded-full bg-accent px-5 text-[15px] font-500 text-white transition-colors enabled:hover:bg-[#0066cc]',
    ],
    ['panel-title', 'mb-4 text-lg font-600 leading-tight tracking-tight'],
    ['theme-toggle-group', 'relative inline-flex items-center gap-1 rounded-full bg-white/8 p-1'],
    [
      'theme-toggle-indicator',
      'pointer-events-none absolute left-1 top-1 h-7 w-7 rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.24)] transition-transform duration-250 ease-out',
    ],
    [
      'theme-toggle-option',
      'relative z-[1] fc h-7 w-7 rounded-full text-white/76 transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
    ],
    ['theme-toggle-option-active', '!text-black hover:!text-black'],
  ],
  presets: [
    presetWind3(),
    presetAttributify(),
    presetIcons({
      scale: 1.2,
      warn: true,
    }),
  ],
  transformers: [transformerDirectives(), transformerVariantGroup()],
  theme: {
    colors: {
      surfacesoft: 'var(--surface-soft)',
      muted: 'var(--muted)',
      accent: 'var(--accent)',
      focus: 'var(--focus)',
    },
  },
})
