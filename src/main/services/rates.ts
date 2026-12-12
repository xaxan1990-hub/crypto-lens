import log from 'electron-log/main'
import type { UsdtRubRate } from '@shared/types'
import { fetchJson } from './http'

const CACHE_MS = 60_000

interface CoinGeckoResponse {
  tether?: {
    rub?: number
    last_updated_at?: number
  }
}

interface CbrResponse {
  Date?: string
  Valute?: {
    USD?: {
      Value?: number
      Previous?: number
    }
  }
}

interface ErApiResponse {
  result?: string
  rates?: {
    RUB?: number
  }
  time_last_update_unix?: number
}

export class RatesService {
  private cached: UsdtRubRate | null = null
  private pending: Promise<UsdtRubRate | null> | null = null

  async getUsdtRub(force = false): Promise<UsdtRubRate | null> {
    if (!force && this.cached && Date.now() - this.cached.updatedAt < CACHE_MS) {
      return this.cached
    }
    if (this.pending) {
      return this.pending
    }
    this.pending = this.fetchRate().finally(() => {
      this.pending = null
    })
    return this.pending
  }

  private async fetchRate(): Promise<UsdtRubRate | null> {
    const errors: string[] = []

    try {
      const response = await fetchJson<CoinGeckoResponse>(
        'https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=rub&include_last_updated_at=true',
        { timeoutMs: 15_000, retries: 0 }
      )
      const rate = Number(response.tether?.rub)
      if (this.isValidRate(rate)) {
        return this.set(rate, 'CoinGecko', response.tether?.last_updated_at ? response.tether.last_updated_at * 1000 : Date.now())
      }
      errors.push('CoinGecko вернул некорректный курс')
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error))
    }

    try {
      const response = await fetchJson<CbrResponse>('https://www.cbr-xml-daily.ru/daily_json.js', {
        timeoutMs: 15_000,
        retries: 0
      })
      const rate = Number(response.Valute?.USD?.Value)
      if (this.isValidRate(rate)) {
        return this.set(rate, 'ЦБ РФ (USD)', Date.now())
      }
      errors.push('ЦБ РФ вернул некорректный курс')
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error))
    }

    try {
      const response = await fetchJson<ErApiResponse>('https://open.er-api.com/v6/latest/USD', {
        timeoutMs: 15_000,
        retries: 0
      })
      const rate = Number(response.rates?.RUB)
      if (response.result === 'success' && this.isValidRate(rate)) {
        return this.set(
          rate,
          'open.er-api (USD)',
          response.time_last_update_unix ? response.time_last_update_unix * 1000 : Date.now()
        )
      }
      errors.push('open.er-api вернул некорректный курс')
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error))
    }

    log.warn('[rates] Не удалось получить курс USDT/RUB:', errors.join('; '))
    if (this.cached) {
      return { ...this.cached, stale: true }
    }
    return null
  }

  private set(rate: number, source: string, updatedAt: number): UsdtRubRate {
    this.cached = {
      rate,
      source,
      updatedAt: Number.isFinite(updatedAt) && updatedAt > 0 ? updatedAt : Date.now()
    }
    return this.cached
  }

  private isValidRate(rate: number): boolean {
    return Number.isFinite(rate) && rate >= 1 && rate <= 1000
  }
}
