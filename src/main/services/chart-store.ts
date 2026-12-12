import { app } from 'electron'
import { join } from 'node:path'
import type { ChartSaveState, SavedIndicator, SavedOverlay } from '@shared/types'
import { JsonStore } from './json-store'

interface ChartStateEntry {
  at: number
  state: ChartSaveState
}

interface ChartStateData {
  states: Record<string, ChartStateEntry>
}

const KEY_RE = /^[A-Z0-9]{2,30}:(1m|5m|15m|1h|4h|1d|1w)$/
const MAX_STATES = 400
const MAX_PAYLOAD = 1_500_000

export class ChartStateStore {
  private readonly store = new JsonStore<ChartStateData>(join(app.getPath('userData'), 'chart-states.json'), () => ({
    states: {}
  }))

  async get(key: string): Promise<ChartSaveState | null> {
    if (!KEY_RE.test(key)) {
      throw new Error('Некорректный ключ графика')
    }
    const data = await this.store.get()
    return data.states[key]?.state ?? null
  }

  async save(key: string, state: ChartSaveState): Promise<void> {
    if (!KEY_RE.test(key)) {
      throw new Error('Некорректный ключ графика')
    }
    const sanitized = this.sanitize(state)
    const serializedLength = JSON.stringify(sanitized).length
    if (serializedLength > MAX_PAYLOAD) {
      throw new Error('Слишком большой объём рисунков для сохранения')
    }
    await this.store.update((data) => {
      data.states[key] = { at: Date.now(), state: sanitized }
      const entries = Object.entries(data.states)
      if (entries.length > MAX_STATES) {
        entries
          .sort((a, b) => a[1].at - b[1].at)
          .slice(0, entries.length - MAX_STATES)
          .forEach(([oldKey]) => delete data.states[oldKey])
      }
    })
  }

  private sanitize(state: ChartSaveState): ChartSaveState {
    const overlays: SavedOverlay[] = Array.isArray(state?.overlays)
      ? state.overlays
          .filter((overlay) => overlay && typeof overlay.name === 'string' && Array.isArray(overlay.points))
          .slice(0, 500)
          .map((overlay) => ({
            name: overlay.name.slice(0, 80),
            points: overlay.points
              .filter((point) => point && (typeof point.timestamp === 'number' || typeof point.value === 'number'))
              .slice(0, 500)
              .map((point) => ({
                timestamp: typeof point.timestamp === 'number' ? point.timestamp : undefined,
                value: typeof point.value === 'number' ? point.value : undefined
              })),
            styles: overlay.styles,
            extendData: overlay.extendData,
            visible: overlay.visible !== false,
            lock: overlay.lock === true,
            zLevel: typeof overlay.zLevel === 'number' ? overlay.zLevel : undefined
          }))
      : []

    const indicators: SavedIndicator[] = Array.isArray(state?.indicators)
      ? state.indicators
          .filter((indicator) => indicator && typeof indicator.name === 'string')
          .slice(0, 20)
          .map((indicator) => ({
            name: indicator.name.slice(0, 40),
            calcParams: Array.isArray(indicator.calcParams)
              ? indicator.calcParams
                  .filter((value) => typeof value === 'number' && Number.isFinite(value))
                  .slice(0, 10)
              : undefined,
            pane: indicator.pane === 'candle' ? 'candle' : 'separate',
            visible: indicator.visible !== false
          }))
      : []

    return { overlays, indicators }
  }
}
