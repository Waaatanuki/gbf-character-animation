import { stageSize } from '../animation/player'
export interface GifExportQualityOption {
  key: 'compact' | 'standard' | 'balanced' | 'high' | 'ultra'
  label: string
  width: number
  height: number
  tickStep: number
  maxTicks: number
  maxColors: number
}

const gifExportBaseQualityOptions: GifExportQualityOption[] = [
  {
    key: 'compact',
    label: '紧凑',
    width: 180,
    height: 210,
    tickStep: 3,
    maxTicks: 300,
    maxColors: 96,
  },
  {
    key: 'standard',
    label: '标准',
    width: 220,
    height: 257,
    tickStep: 2,
    maxTicks: 330,
    maxColors: 128,
  },
  {
    key: 'balanced',
    label: '平衡',
    width: 240,
    height: 280,
    tickStep: 2,
    maxTicks: 360,
    maxColors: 160,
  },
  {
    key: 'high',
    label: '高清',
    width: 300,
    height: 350,
    tickStep: 1,
    maxTicks: 420,
    maxColors: 224,
  },
  {
    key: 'ultra',
    label: '极清',
    width: stageSize,
    height: stageSize,
    tickStep: 1,
    maxTicks: 480,
    maxColors: 256,
  },
]

function getAspectFitSize(sourceWidth: number, sourceHeight: number, maxWidth: number, maxHeight: number) {
  if (sourceWidth <= 0 || sourceHeight <= 0) {
    return {
      width: Math.max(1, Math.round(maxWidth)),
      height: Math.max(1, Math.round(maxHeight)),
    }
  }

  const scale = Math.min(maxWidth / sourceWidth, maxHeight / sourceHeight)

  return {
    width: Math.max(1, Math.round(sourceWidth * scale)),
    height: Math.max(1, Math.round(sourceHeight * scale)),
  }
}

export function qualityOptions(sourceWidth = stageSize, sourceHeight = stageSize) {
  return gifExportBaseQualityOptions.map(option => {
    if (option.key === 'ultra') {
      return {
        ...option,
        width: sourceWidth,
        height: sourceHeight,
      }
    }

    const maxWidth = option.key === 'high' ? Math.max(option.width, Math.round(sourceWidth * 0.75)) : option.width
    const maxHeight = option.key === 'high' ? Math.max(option.height, Math.round(sourceHeight * 0.75)) : option.height
    const { width, height } = getAspectFitSize(sourceWidth, sourceHeight, maxWidth, maxHeight)

    return {
      ...option,
      width,
      height,
    }
  })
}
