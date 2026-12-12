import { registerIndicator, registerLocale, registerOverlay } from 'klinecharts'

let registered = false

export function registerCustomChartParts(): void {
  if (registered) {
    return
  }
  registered = true

  registerLocale('ru-RU', {
    time: 'Время: ',
    open: 'Откр: ',
    high: 'Макс: ',
    low: 'Мин: ',
    close: 'Закр: ',
    volume: 'Объём: ',
    turnover: 'Оборот: ',
    change: 'Изм: ',
    second: 'сек',
    minute: 'мин',
    hour: 'ч',
    day: 'д',
    week: 'нед',
    month: 'мес',
    year: 'г'
  })

  registerOverlay({
    name: 'rect',
    totalStep: 3,
    needDefaultPointFigure: true,
    needDefaultXAxisFigure: true,
    needDefaultYAxisFigure: true,
    createPointFigures: ({ coordinates }) => {
      if (coordinates.length < 2) {
        return []
      }
      const [first, second] = coordinates
      return [
        {
          type: 'rect',
          attrs: {
            x: Math.min(first.x, second.x),
            y: Math.min(first.y, second.y),
            width: Math.abs(second.x - first.x),
            height: Math.abs(second.y - first.y)
          }
        }
      ]
    }
  })

  registerOverlay({
    name: 'note',
    totalStep: 2,
    needDefaultPointFigure: true,
    createPointFigures: ({ overlay, coordinates }) => {
      if (coordinates.length === 0) {
        return []
      }
      const text = typeof overlay.extendData === 'string' ? overlay.extendData.trim() : ''
      if (!text) {
        return []
      }
      return [
        {
          type: 'text',
          attrs: {
            x: coordinates[0].x + 8,
            y: coordinates[0].y - 10,
            text,
            align: 'left',
            baseline: 'bottom'
          },
          styles: {
            color: '#f8fafc',
            backgroundColor: 'rgba(15, 19, 26, 0.92)',
            borderColor: '#f5b83d',
            borderSize: 1,
            borderStyle: 'solid',
            borderRadius: 4,
            size: 13,
            paddingLeft: 8,
            paddingRight: 8,
            paddingTop: 5,
            paddingBottom: 5
          }
        }
      ]
    }
  })

  registerIndicator<{ atr: number | null }, number>({
    name: 'ATR',
    shortName: 'ATR',
    series: 'normal',
    calcParams: [14],
    precision: 2,
    figures: [{ key: 'atr', title: 'ATR: ', type: 'line' }],
    calc: (dataList, indicator) => {
      const period = Math.max(1, Math.round(Number(indicator.calcParams[0]) || 14))
      let previousClose: number | null = null
      const trueRanges: number[] = []
      return dataList.map((data, index) => {
        const trueRange =
          previousClose === null
            ? data.high - data.low
            : Math.max(data.high - data.low, Math.abs(data.high - previousClose), Math.abs(data.low - previousClose))
        previousClose = data.close
        trueRanges.push(trueRange)
        if (index < period - 1) {
          return { atr: null }
        }
        const window = trueRanges.slice(index - period + 1, index + 1)
        return { atr: window.reduce((sum, value) => sum + value, 0) / period }
      })
    }
  })
}
