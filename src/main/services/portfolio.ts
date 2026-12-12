import { app } from 'electron'
import { join } from 'node:path'
import { randomUUID } from 'node:crypto'
import type { PortfolioAddInput, PortfolioTransaction } from '@shared/types'
import { JsonStore } from './json-store'

interface PortfolioState {
  transactions: PortfolioTransaction[]
}

const SYMBOL_RE = /^[A-Z0-9]{2,30}USDT$/
const MAX_TRANSACTIONS = 5000
const EPSILON = 1e-9

export class PortfolioService {
  private readonly store = new JsonStore<PortfolioState>(join(app.getPath('userData'), 'portfolio.json'), () => ({
    transactions: []
  }))

  async list(): Promise<PortfolioTransaction[]> {
    const state = await this.store.get()
    return this.sort(state.transactions)
  }

  async add(rawInput: PortfolioAddInput): Promise<PortfolioTransaction[]> {
    const symbol = String(rawInput?.symbol ?? '').trim().toUpperCase()
    if (!SYMBOL_RE.test(symbol)) {
      throw new Error('Выбери торговую пару к USDT')
    }
    if (rawInput.side !== 'buy' && rawInput.side !== 'sell') {
      throw new Error('Неизвестный тип операции')
    }
    const amount = Number(rawInput.amount)
    const rubAmount = Number(rawInput.rubAmount)
    if (!Number.isFinite(amount) || amount <= 0 || amount > 1e12) {
      throw new Error('Количество крипты должно быть больше нуля')
    }
    if (!Number.isFinite(rubAmount) || rubAmount <= 0 || rubAmount > 1e15) {
      throw new Error('Сумма в рублях должна быть больше нуля')
    }
    const dateValue = Number(rawInput.date)
    const date =
      Number.isFinite(dateValue) && dateValue >= Date.UTC(2000, 0, 1) && dateValue <= Date.now() + 86_400_000
        ? dateValue
        : Date.now()
    const note = typeof rawInput.note === 'string' ? rawInput.note.trim().slice(0, 300) : undefined

    const state = await this.store.update((data) => {
      if (data.transactions.length >= MAX_TRANSACTIONS) {
        throw new Error('Слишком много операций в портфеле')
      }
      if (rawInput.side === 'sell') {
        const available = this.netQuantity(data.transactions, symbol)
        if (amount > available + EPSILON) {
          throw new Error(`Недостаточно ${symbol.replace(/USDT$/, '')}: доступно ${this.formatNumber(available)}`)
        }
      }
      data.transactions.push({
        id: randomUUID(),
        symbol,
        side: rawInput.side,
        amount,
        rubAmount,
        date,
        note: note || undefined,
        createdAt: Date.now()
      })
    })

    return this.sort(state.transactions)
  }

  async remove(id: string): Promise<PortfolioTransaction[]> {
    const state = await this.store.update((data) => {
      const next = data.transactions.filter((transaction) => transaction.id !== id)
      if (next.length === data.transactions.length) {
        throw new Error('Операция не найдена')
      }
      this.assertNoNegativeBalances(next)
      data.transactions = next
    })
    return this.sort(state.transactions)
  }

  async clear(): Promise<void> {
    await this.store.update((data) => {
      data.transactions = []
    })
  }

  private sort(transactions: PortfolioTransaction[]): PortfolioTransaction[] {
    return [...transactions].sort((a, b) => b.date - a.date || b.createdAt - a.createdAt)
  }

  private netQuantity(transactions: PortfolioTransaction[], symbol: string): number {
    return transactions.reduce((total, transaction) => {
      if (transaction.symbol !== symbol) {
        return total
      }
      return total + (transaction.side === 'buy' ? transaction.amount : -transaction.amount)
    }, 0)
  }

  private assertNoNegativeBalances(transactions: PortfolioTransaction[]): void {
    const symbols = new Set(transactions.map((transaction) => transaction.symbol))
    for (const symbol of symbols) {
      if (this.netQuantity(transactions, symbol) < -EPSILON) {
        throw new Error(`Нельзя удалить операцию: по ${symbol.replace(/USDT$/, '')} образовался отрицательный остаток`)
      }
    }
  }

  private formatNumber(value: number): string {
    return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 8 }).format(value)
  }
}
