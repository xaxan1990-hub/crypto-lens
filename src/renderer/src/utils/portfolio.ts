import type { PortfolioTransaction, SymbolInfo, UsdtRubRate } from '@shared/types'

export interface PortfolioPosition {
  symbol: string
  baseAsset: string
  quantity: number
  boughtAmount: number
  boughtRub: number
  soldAmount: number
  soldRub: number
  avgBuyPriceRub: number
  currentPriceUsdt: number | null
  currentPriceRub: number | null
  currentValueRub: number
  costRemainingRub: number
  realizedPnlRub: number
  unrealizedPnlRub: number
  totalPnlRub: number
  roiPercent: number
  hasPrice: boolean
}

export interface PortfolioSummary {
  positions: PortfolioPosition[]
  totalValueRub: number
  totalInvestedRub: number
  totalSoldRub: number
  realizedPnlRub: number
  unrealizedPnlRub: number
  totalPnlRub: number
  roiPercent: number
  netCashRub: number
}

interface Accumulator {
  boughtAmount: number
  boughtRub: number
  soldAmount: number
  soldRub: number
}

export function calculatePortfolio(
  transactions: PortfolioTransaction[],
  prices: Record<string, SymbolInfo>,
  rubRate: UsdtRubRate | null
): PortfolioSummary {
  const groups = new Map<string, Accumulator>()
  for (const transaction of transactions) {
    const current = groups.get(transaction.symbol) ?? { boughtAmount: 0, boughtRub: 0, soldAmount: 0, soldRub: 0 }
    if (transaction.side === 'buy') {
      current.boughtAmount += transaction.amount
      current.boughtRub += transaction.rubAmount
    } else {
      current.soldAmount += transaction.amount
      current.soldRub += transaction.rubAmount
    }
    groups.set(transaction.symbol, current)
  }

  const rate = rubRate?.rate ?? 0
  const positions: PortfolioPosition[] = []
  for (const [symbol, accumulator] of groups) {
    const info = prices[symbol]
    const quantity = accumulator.boughtAmount - accumulator.soldAmount
    const avgBuyPriceRub = accumulator.boughtAmount > 0 ? accumulator.boughtRub / accumulator.boughtAmount : 0
    const currentPriceUsdt = info?.lastPrice ?? null
    const currentPriceRub = currentPriceUsdt !== null && rate > 0 ? currentPriceUsdt * rate : null
    const hasPrice = currentPriceRub !== null
    const currentValueRub = hasPrice ? quantity * currentPriceRub : 0
    const costRemainingRub = quantity * avgBuyPriceRub
    const realizedPnlRub = accumulator.soldRub - accumulator.soldAmount * avgBuyPriceRub
    const unrealizedPnlRub = hasPrice ? currentValueRub - costRemainingRub : 0
    const totalPnlRub = realizedPnlRub + unrealizedPnlRub
    positions.push({
      symbol,
      baseAsset: info?.baseAsset ?? symbol.replace(/USDT$/, ''),
      quantity,
      boughtAmount: accumulator.boughtAmount,
      boughtRub: accumulator.boughtRub,
      soldAmount: accumulator.soldAmount,
      soldRub: accumulator.soldRub,
      avgBuyPriceRub,
      currentPriceUsdt,
      currentPriceRub,
      currentValueRub,
      costRemainingRub,
      realizedPnlRub,
      unrealizedPnlRub,
      totalPnlRub,
      roiPercent: accumulator.boughtRub > 0 ? (totalPnlRub / accumulator.boughtRub) * 100 : 0,
      hasPrice
    })
  }

  positions.sort((a, b) => b.currentValueRub - a.currentValueRub || b.boughtRub - a.boughtRub)

  const totalValueRub = positions.reduce((sum, position) => sum + position.currentValueRub, 0)
  const totalInvestedRub = positions.reduce((sum, position) => sum + position.boughtRub, 0)
  const totalSoldRub = positions.reduce((sum, position) => sum + position.soldRub, 0)
  const realizedPnlRub = positions.reduce((sum, position) => sum + position.realizedPnlRub, 0)
  const unrealizedPnlRub = positions.reduce((sum, position) => sum + position.unrealizedPnlRub, 0)
  const totalPnlRub = realizedPnlRub + unrealizedPnlRub

  return {
    positions,
    totalValueRub,
    totalInvestedRub,
    totalSoldRub,
    realizedPnlRub,
    unrealizedPnlRub,
    totalPnlRub,
    roiPercent: totalInvestedRub > 0 ? (totalPnlRub / totalInvestedRub) * 100 : 0,
    netCashRub: totalSoldRub - totalInvestedRub
  }
}
