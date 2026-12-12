import log from 'electron-log/main'
import {
  INTERVALS,
  type Candle,
  type CandleRequest,
  type DataSourcePreference,
  type MarketSource,
  type SymbolInfo,
  type SymbolQuery
} from '@shared/types'
import { fetchJson } from './http'
import type { SettingsService } from './settings'

const BYBIT_BASE = 'https://api.bybit.com'
const BINANCE_BASE = 'https://api.binance.com'
const MAX_LIMIT = 1000
const SYMBOL_RE = /^[A-Z0-9]{2,30}$/

const BYBIT_INTERVALS: Record<string, string> = {
  '1m': '1',
  '5m': '5',
  '15m': '15',
  '1h': '60',
  '4h': '240',
  '1d': 'D',
  '1w': 'W'
}

interface BybitEnvelope<T> {
  retCode: number
  retMsg: string
  result: T
}

interface BybitTicker {
  symbol: string
  lastPrice: string
  price24hPcnt: string
  turnover24h: string
  volume24h: string
}

interface BybitInstrument {
  symbol: string
  baseCoin: string
  quoteCoin: string
  status: string
  priceScale: string
  lotSizeFilter?: {
    qtyStep?: string
  }
}

interface BybitInstrumentMeta {
  baseAsset: string
  quoteAsset: string
  pricePrecision: number
  volumePrecision: number
  status: string
}

interface BinanceExchangeInfo {
  symbols: Array<{
    symbol: string
    status: string
    baseAsset: string
    quoteAsset: string
    isSpotTradingAllowed: boolean
    filters: Array<{ filterType: string; tickSize?: string; stepSize?: string }>
  }>
}

interface BinanceTicker {
  symbol: string
  lastPrice: string
  priceChangePercent: string
  quoteVolume: string
}

const decimalsOf = (value: string | undefined): number => {
  if (!value) {
    return 2
  }
  const normalized = value.includes('.') ? value.replace(/0+$/, '') : value
  const dot = normalized.indexOf('.')
  return dot === -1 ? 0 : normalized.length - dot - 1
}

const clampLimit = (limit?: number): number => Math.min(MAX_LIMIT, Math.max(1, Math.round(limit ?? MAX_LIMIT)))

export class MarketService {
  private bybitInstruments: { at: number; data: Map<string, BybitInstrumentMeta> } | null = null
  private binanceInstruments: { at: number; data: Map<string, BybitInstrumentMeta> } | null = null

  constructor(private readonly settings: SettingsService) {}

  async getCandles(request: CandleRequest): Promise<Candle[]> {
    const symbol = String(request.symbol ?? '').toUpperCase()
    if (!SYMBOL_RE.test(symbol)) {
      throw new Error('Некорректная торговая пара')
    }
    if (!(INTERVALS as readonly string[]).includes(request.interval)) {
      throw new Error('Некорректный таймфрейм')
    }
    const limit = clampLimit(request.limit)
    const preference = await this.sourcePreference()

    return this.withSource(
      preference,
      () => this.getBybitCandles(symbol, request.interval, request.before, limit),
      () => this.getBinanceCandles(symbol, request.interval, request.before, limit)
    )
  }

  async getSymbols(query: SymbolQuery = {}): Promise<SymbolInfo[]> {
    const preference = await this.sourcePreference()
    const limit = Math.min(300, Math.max(1, Math.round(query.limit ?? 100)))
    const search = (query.search ?? '').trim().toUpperCase()

    return this.withSource(
      preference,
      async () => {
        const [tickers, instruments] = await Promise.all([this.fetchBybitTickers(), this.getBybitInstruments()])
        const list: SymbolInfo[] = []
        for (const ticker of tickers) {
          if (!ticker.symbol.endsWith('USDT')) {
            continue
          }
          const meta = instruments.get(ticker.symbol)
          if (!meta || meta.status !== 'Trading' || meta.quoteAsset !== 'USDT') {
            continue
          }
          if (search && !ticker.symbol.includes(search)) {
            continue
          }
          const info = this.toBybitSymbolInfo(ticker, meta)
          if (info) {
            list.push(info)
          }
        }
        return list.sort((a, b) => b.volume24h - a.volume24h).slice(0, limit)
      },
      async () => {
        const [tickers, instruments] = await Promise.all([this.fetchBinanceTickers(), this.getBinanceInstruments()])
        const list: SymbolInfo[] = []
        for (const ticker of tickers) {
          if (!ticker.symbol.endsWith('USDT')) {
            continue
          }
          const meta = instruments.get(ticker.symbol)
          if (!meta || meta.status !== 'TRADING' || meta.quoteAsset !== 'USDT') {
            continue
          }
          if (search && !ticker.symbol.includes(search)) {
            continue
          }
          const info = this.toBinanceSymbolInfo(ticker, meta)
          if (info) {
            list.push(info)
          }
        }
        return list.sort((a, b) => b.volume24h - a.volume24h).slice(0, limit)
      }
    )
  }

  async getPrices(symbolsRaw: string[]): Promise<Record<string, SymbolInfo>> {
    const requested = [
      ...new Set(
        (Array.isArray(symbolsRaw) ? symbolsRaw : [])
          .map((symbol) => String(symbol ?? '').trim().toUpperCase())
          .filter((symbol) => SYMBOL_RE.test(symbol))
      )
    ].slice(0, 100)
    if (requested.length === 0) {
      return {}
    }
    const preference = await this.sourcePreference()
    const wanted = new Set(requested)

    return this.withSource(
      preference,
      async () => {
        const [tickers, instruments] = await Promise.all([this.fetchBybitTickers(), this.getBybitInstruments()])
        const prices: Record<string, SymbolInfo> = {}
        for (const ticker of tickers) {
          if (!wanted.has(ticker.symbol)) {
            continue
          }
          const meta = instruments.get(ticker.symbol)
          if (!meta || meta.status !== 'Trading' || meta.quoteAsset !== 'USDT') {
            continue
          }
          const info = this.toBybitSymbolInfo(ticker, meta)
          if (info) {
            prices[ticker.symbol] = info
          }
        }
        return prices
      },
      async () => {
        const [tickers, instruments] = await Promise.all([this.fetchBinanceTickers(), this.getBinanceInstruments()])
        const prices: Record<string, SymbolInfo> = {}
        for (const ticker of tickers) {
          if (!wanted.has(ticker.symbol)) {
            continue
          }
          const meta = instruments.get(ticker.symbol)
          if (!meta || meta.status !== 'TRADING' || meta.quoteAsset !== 'USDT') {
            continue
          }
          const info = this.toBinanceSymbolInfo(ticker, meta)
          if (info) {
            prices[ticker.symbol] = info
          }
        }
        return prices
      }
    )
  }

  async getSymbolInfo(symbolRaw: string): Promise<SymbolInfo> {
    const symbol = String(symbolRaw ?? '').toUpperCase()
    if (!SYMBOL_RE.test(symbol)) {
      throw new Error('Некорректная торговая пара')
    }
    const preference = await this.sourcePreference()

    return this.withSource(
      preference,
      async () => {
        const [tickerResponse, instruments] = await Promise.all([
          fetchJson<BybitEnvelope<{ list: BybitTicker[] }>>(
            `${BYBIT_BASE}/v5/market/tickers?category=spot&symbol=${encodeURIComponent(symbol)}`
          ),
          this.getBybitInstruments()
        ])
        if (tickerResponse.retCode !== 0) {
          throw new Error(tickerResponse.retMsg || 'Bybit вернул ошибку')
        }
        const ticker = tickerResponse.result.list[0]
        const meta = instruments.get(symbol)
        if (!ticker || !meta) {
          throw new Error(`Пара ${symbol} не найдена`)
        }
        const info = this.toBybitSymbolInfo(ticker, meta)
        if (!info) {
          throw new Error(`Пара ${symbol} недоступна`)
        }
        return info
      },
      async () => {
        const [ticker, instruments] = await Promise.all([
          fetchJson<BinanceTicker>(`${BINANCE_BASE}/api/v3/ticker/24hr?symbol=${encodeURIComponent(symbol)}`),
          this.getBinanceInstruments()
        ])
        const meta = instruments.get(symbol)
        if (!ticker || !meta) {
          throw new Error(`Пара ${symbol} не найдена`)
        }
        const info = this.toBinanceSymbolInfo(ticker, meta)
        if (!info) {
          throw new Error(`Пара ${symbol} недоступна`)
        }
        return info
      }
    )
  }

  private async sourcePreference(): Promise<DataSourcePreference> {
    const stored = await this.settings.getStored()
    return stored.dataSource
  }

  private async withSource<T>(
    preference: DataSourcePreference,
    bybit: () => Promise<T>,
    binance: () => Promise<T>
  ): Promise<T> {
    if (preference === 'bybit') {
      return bybit()
    }
    if (preference === 'binance') {
      return binance()
    }
    try {
      return await bybit()
    } catch (error) {
      log.warn('[market] Bybit недоступен, переключаюсь на Binance:', error)
      return binance()
    }
  }

  private async getBybitCandles(symbol: string, interval: string, before: number | undefined, limit: number): Promise<Candle[]> {
    const params = new URLSearchParams({
      category: 'spot',
      symbol,
      interval: BYBIT_INTERVALS[interval],
      limit: String(limit)
    })
    if (before) {
      params.set('end', String(before - 1))
    }
    const response = await fetchJson<BybitEnvelope<{ list: string[][] }>>(`${BYBIT_BASE}/v5/market/kline?${params.toString()}`)
    if (response.retCode !== 0) {
      throw new Error(response.retMsg || 'Bybit вернул ошибку')
    }
    const candles = response.result.list
      .map((row) => ({
        timestamp: Number(row[0]),
        open: Number(row[1]),
        high: Number(row[2]),
        low: Number(row[3]),
        close: Number(row[4]),
        volume: Number(row[5]),
        turnover: Number(row[6] ?? 0)
      }))
      .filter((c) => Number.isFinite(c.timestamp) && Number.isFinite(c.close) && c.close > 0)
      .filter((c) => (before ? c.timestamp < before : true))
      .sort((a, b) => a.timestamp - b.timestamp)

    if (candles.length === 0) {
      throw new Error(`Bybit не вернул свечи для ${symbol}`)
    }
    return candles
  }

  private async getBinanceCandles(symbol: string, interval: string, before: number | undefined, limit: number): Promise<Candle[]> {
    const params = new URLSearchParams({
      symbol,
      interval,
      limit: String(limit)
    })
    if (before) {
      params.set('endTime', String(before - 1))
    }
    const rows = await fetchJson<unknown[][]>(`${BINANCE_BASE}/api/v3/klines?${params.toString()}`)
    const candles = rows
      .map((row) => ({
        timestamp: Number(row[0]),
        open: Number(row[1]),
        high: Number(row[2]),
        low: Number(row[3]),
        close: Number(row[4]),
        volume: Number(row[5]),
        turnover: Number(row[7] ?? 0)
      }))
      .filter((c) => Number.isFinite(c.timestamp) && Number.isFinite(c.close) && c.close > 0)
      .filter((c) => (before ? c.timestamp < before : true))
      .sort((a, b) => a.timestamp - b.timestamp)

    if (candles.length === 0) {
      throw new Error(`Binance не вернул свечи для ${symbol}`)
    }
    return candles
  }

  private async fetchBybitTickers(): Promise<BybitTicker[]> {
    const response = await fetchJson<BybitEnvelope<{ list: BybitTicker[] }>>(`${BYBIT_BASE}/v5/market/tickers?category=spot`)
    if (response.retCode !== 0) {
      throw new Error(response.retMsg || 'Bybit вернул ошибку')
    }
    return response.result.list
  }

  private async fetchBinanceTickers(): Promise<BinanceTicker[]> {
    return fetchJson<BinanceTicker[]>(`${BINANCE_BASE}/api/v3/ticker/24hr`)
  }

  private async getBybitInstruments(): Promise<Map<string, BybitInstrumentMeta>> {
    if (this.bybitInstruments && Date.now() - this.bybitInstruments.at < 30 * 60_000) {
      return this.bybitInstruments.data
    }
    const response = await fetchJson<BybitEnvelope<{ list: BybitInstrument[] }>>(
      `${BYBIT_BASE}/v5/market/instruments-info?category=spot&limit=1000`
    )
    if (response.retCode !== 0) {
      throw new Error(response.retMsg || 'Bybit вернул ошибку')
    }
    const data = new Map<string, BybitInstrumentMeta>()
    for (const instrument of response.result.list) {
      data.set(instrument.symbol, {
        baseAsset: instrument.baseCoin,
        quoteAsset: instrument.quoteCoin,
        pricePrecision: Number.isFinite(Number(instrument.priceScale)) ? Number(instrument.priceScale) : 2,
        volumePrecision: Math.min(4, Math.max(2, decimalsOf(instrument.lotSizeFilter?.qtyStep))),
        status: instrument.status
      })
    }
    this.bybitInstruments = { at: Date.now(), data }
    return data
  }

  private async getBinanceInstruments(): Promise<Map<string, BybitInstrumentMeta>> {
    if (this.binanceInstruments && Date.now() - this.binanceInstruments.at < 30 * 60_000) {
      return this.binanceInstruments.data
    }
    const response = await fetchJson<BinanceExchangeInfo>(`${BINANCE_BASE}/api/v3/exchangeInfo`)
    const data = new Map<string, BybitInstrumentMeta>()
    for (const instrument of response.symbols) {
      if (!instrument.isSpotTradingAllowed) {
        continue
      }
      const priceFilter = instrument.filters.find((filter) => filter.filterType === 'PRICE_FILTER')
      const lotFilter = instrument.filters.find((filter) => filter.filterType === 'LOT_SIZE')
      data.set(instrument.symbol, {
        baseAsset: instrument.baseAsset,
        quoteAsset: instrument.quoteAsset,
        pricePrecision: Math.min(8, Math.max(0, decimalsOf(priceFilter?.tickSize))),
        volumePrecision: Math.min(4, Math.max(2, decimalsOf(lotFilter?.stepSize))),
        status: instrument.status
      })
    }
    this.binanceInstruments = { at: Date.now(), data }
    return data
  }

  private toBybitSymbolInfo(ticker: BybitTicker, meta: BybitInstrumentMeta): SymbolInfo | null {
    const lastPrice = Number(ticker.lastPrice)
    if (!Number.isFinite(lastPrice) || lastPrice <= 0) {
      return null
    }
    return {
      symbol: ticker.symbol,
      baseAsset: meta.baseAsset,
      quoteAsset: meta.quoteAsset,
      pricePrecision: meta.pricePrecision,
      volumePrecision: meta.volumePrecision,
      lastPrice,
      change24h: Number(ticker.price24hPcnt) * 100,
      volume24h: Number(ticker.turnover24h) || 0,
      source: 'bybit'
    }
  }

  private toBinanceSymbolInfo(ticker: BinanceTicker, meta: BybitInstrumentMeta): SymbolInfo | null {
    const lastPrice = Number(ticker.lastPrice)
    if (!Number.isFinite(lastPrice) || lastPrice <= 0) {
      return null
    }
    return {
      symbol: ticker.symbol,
      baseAsset: meta.baseAsset,
      quoteAsset: meta.quoteAsset,
      pricePrecision: meta.pricePrecision,
      volumePrecision: meta.volumePrecision,
      lastPrice,
      change24h: Number(ticker.priceChangePercent) || 0,
      volume24h: Number(ticker.quoteVolume) || 0,
      source: 'binance'
    }
  }
}
