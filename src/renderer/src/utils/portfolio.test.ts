import { describe, expect, it } from 'vitest'
import type { PortfolioTransaction, SymbolInfo, UsdtRubRate } from '@shared/types'
import { calculatePortfolio } from './portfolio'

const rate: UsdtRubRate = { rate: 80, source: 'test', updatedAt: Date.now() }
const prices: Record<string, SymbolInfo> = {
  BTCUSDT: {
    symbol: 'BTCUSDT',
    baseAsset: 'BTC',
    quoteAsset: 'USDT',
    pricePrecision: 2,
    volumePrecision: 2,
    lastPrice: 1000,
    change24h: 0,
    volume24h: 0,
    source: 'bybit'
  }
}

const transactions: PortfolioTransaction[] = [
  {
    id: '1',
    symbol: 'BTCUSDT',
    side: 'buy',
    amount: 1,
    rubAmount: 70_000,
    date: 1,
    createdAt: 1
  },
  {
    id: '2',
    symbol: 'BTCUSDT',
    side: 'buy',
    amount: 1,
    rubAmount: 90_000,
    date: 2,
    createdAt: 2
  },
  {
    id: '3',
    symbol: 'BTCUSDT',
    side: 'sell',
    amount: 0.5,
    rubAmount: 45_000,
    date: 3,
    createdAt: 3
  }
]

describe('calculatePortfolio', () => {
  it('считает среднюю цену, реализованную и нереализованную прибыль', () => {
    const result = calculatePortfolio(transactions, prices, rate)
    const position = result.positions[0]
    expect(position.quantity).toBeCloseTo(1.5)
    expect(position.avgBuyPriceRub).toBeCloseTo(80_000)
    expect(position.realizedPnlRub).toBeCloseTo(5_000)
    expect(position.currentPriceRub).toBeCloseTo(80_000)
    expect(position.currentValueRub).toBeCloseTo(120_000)
    expect(position.unrealizedPnlRub).toBeCloseTo(0)
    expect(position.totalPnlRub).toBeCloseTo(5_000)
    expect(result.totalInvestedRub).toBe(160_000)
    expect(result.totalSoldRub).toBe(45_000)
  })

  it('возвращает нули для пустого портфеля', () => {
    const result = calculatePortfolio([], {}, null)
    expect(result.positions).toHaveLength(0)
    expect(result.totalValueRub).toBe(0)
    expect(result.totalPnlRub).toBe(0)
  })
})
