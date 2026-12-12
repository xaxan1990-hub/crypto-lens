export interface IndicatorMeta {
  name: string
  label: string
  description: string
  pane: 'candle' | 'separate'
  calcParams: number[]
}

export const INDICATORS: IndicatorMeta[] = [
  {
    name: 'MA',
    label: 'MA',
    description: 'Скользящая средняя',
    pane: 'candle',
    calcParams: [5, 10, 30, 60]
  },
  {
    name: 'EMA',
    label: 'EMA',
    description: 'Экспоненциальная скользящая средняя',
    pane: 'candle',
    calcParams: [6, 12, 20]
  },
  {
    name: 'BOLL',
    label: 'BOLL',
    description: 'Полосы Боллинджера',
    pane: 'candle',
    calcParams: [20, 2]
  },
  {
    name: 'SAR',
    label: 'SAR',
    description: 'Параболический SAR',
    pane: 'candle',
    calcParams: [2, 2, 20]
  },
  {
    name: 'BBI',
    label: 'BBI',
    description: 'Индикатор BBI',
    pane: 'candle',
    calcParams: [3, 6, 12, 24]
  },
  {
    name: 'VOL',
    label: 'VOL',
    description: 'Объём торгов (без MA по умолчанию)',
    pane: 'separate',
    calcParams: []
  },
  {
    name: 'MACD',
    label: 'MACD',
    description: 'Схождение/расхождение скользящих средних',
    pane: 'separate',
    calcParams: [12, 26, 9]
  },
  {
    name: 'RSI',
    label: 'RSI',
    description: 'Индекс относительной силы',
    pane: 'separate',
    calcParams: [6, 12, 24]
  },
  {
    name: 'KDJ',
    label: 'KDJ',
    description: 'Стохастический осциллятор KDJ',
    pane: 'separate',
    calcParams: [9, 3, 3]
  },
  {
    name: 'CCI',
    label: 'CCI',
    description: 'Индекс товарного канала',
    pane: 'separate',
    calcParams: [20]
  },
  {
    name: 'WR',
    label: 'WR',
    description: 'Williams %R',
    pane: 'separate',
    calcParams: [6, 10, 14]
  },
  {
    name: 'DMI',
    label: 'DMI',
    description: 'Индекс направленного движения',
    pane: 'separate',
    calcParams: [14, 6]
  },
  {
    name: 'BIAS',
    label: 'BIAS',
    description: 'Отклонение цены от средней',
    pane: 'separate',
    calcParams: [6, 12, 24]
  },
  {
    name: 'ROC',
    label: 'ROC',
    description: 'Скорость изменения цены',
    pane: 'separate',
    calcParams: [12, 6]
  },
  {
    name: 'OBV',
    label: 'OBV',
    description: 'Объёмный баланс',
    pane: 'separate',
    calcParams: [30]
  },
  {
    name: 'TRIX',
    label: 'TRIX',
    description: 'Тройная экспоненциальная средняя',
    pane: 'separate',
    calcParams: [12, 9]
  },
  {
    name: 'PSY',
    label: 'PSY',
    description: 'Психологический индикатор',
    pane: 'separate',
    calcParams: [12, 6]
  },
  {
    name: 'AO',
    label: 'AO',
    description: 'Awesome Oscillator',
    pane: 'separate',
    calcParams: [5, 34]
  },
  {
    name: 'ATR',
    label: 'ATR',
    description: 'Средний истинный диапазон',
    pane: 'separate',
    calcParams: [14]
  },
  {
    name: 'DMA',
    label: 'DMA',
    description: 'Разница скользящих средних',
    pane: 'separate',
    calcParams: [10, 50, 10]
  },
  {
    name: 'VR',
    label: 'VR',
    description: 'Volume Ratio',
    pane: 'separate',
    calcParams: [26, 6]
  },
  {
    name: 'MTM',
    label: 'MTM',
    description: 'Momentum',
    pane: 'separate',
    calcParams: [12, 6]
  }
]

export const INDICATOR_MAP = new Map(INDICATORS.map((indicator) => [indicator.name, indicator]))
