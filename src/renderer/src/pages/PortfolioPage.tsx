import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  CircleDollarSign,
  Coins,
  Info,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet
} from 'lucide-react'
import type {
  PortfolioAddInput,
  PortfolioSide,
  PortfolioTransaction,
  SymbolInfo,
  UsdtRubRate
} from '@shared/types'
import { calculatePortfolio, type PortfolioPosition } from '../utils/portfolio'
import { formatPrice, formatQuantity, formatRub, formatRubPrice } from '../utils/format'
import { useToast } from '../components/Toast'
import { Modal } from '../components/Modal'
import { SymbolPicker } from '../components/SymbolPicker'

interface PortfolioPageProps {
  rubRate: UsdtRubRate | null
  onRefreshRate: () => Promise<void>
}

type PortfolioViewMode = 'simple' | 'detailed'
const PORTFOLIO_VIEW_KEY = 'crypto-lens-portfolio-view'

function readViewMode(): PortfolioViewMode {
  try {
    return window.localStorage.getItem(PORTFOLIO_VIEW_KEY) === 'simple' ? 'simple' : 'detailed'
  } catch {
    return 'detailed'
  }
}

export function PortfolioPage({ rubRate, onRefreshRate }: PortfolioPageProps): React.JSX.Element {
  const { showToast } = useToast()
  const [transactions, setTransactions] = useState<PortfolioTransaction[]>([])
  const [prices, setPrices] = useState<Record<string, SymbolInfo>>({})
  const [loading, setLoading] = useState(true)
  const [pricesLoading, setPricesLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editorSide, setEditorSide] = useState<PortfolioSide>('buy')
  const [viewMode, setViewMode] = useState<PortfolioViewMode>(() => readViewMode())

  const loadTransactions = async (): Promise<PortfolioTransaction[]> => {
    const list = await window.api.portfolio.list()
    setTransactions(list)
    return list
  }

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const list = await window.api.portfolio.list()
        if (!cancelled) {
          setTransactions(list)
          setLoading(false)
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(cleanError(loadError))
          setLoading(false)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const symbolsKey = useMemo(
    () => [...new Set(transactions.map((transaction) => transaction.symbol))].sort().join(','),
    [transactions]
  )

  useEffect(() => {
    if (!symbolsKey) {
      setPrices({})
      return
    }
    let cancelled = false
    const loadPrices = async (): Promise<void> => {
      setPricesLoading(true)
      try {
        const result = await window.api.market.getPrices(symbolsKey.split(','))
        if (!cancelled) {
          setPrices(result)
        }
      } catch {
        // При отсутствии цен показываем то, что есть.
      } finally {
        if (!cancelled) {
          setPricesLoading(false)
        }
      }
    }
    void loadPrices()
    const timer = window.setInterval(() => {
      void loadPrices()
    }, 60_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [symbolsKey])

  const summary = useMemo(() => calculatePortfolio(transactions, prices, rubRate), [transactions, prices, rubRate])
  const hasRate = Boolean(rubRate && rubRate.rate > 0)
  const totalResultClass = summary.totalPnlRub >= 0 ? 'positive' : 'negative'

  const openEditor = (side: PortfolioSide): void => {
    setEditorSide(side)
    setEditorOpen(true)
  }

  const switchViewMode = (mode: PortfolioViewMode): void => {
    setViewMode(mode)
    try {
      window.localStorage.setItem(PORTFOLIO_VIEW_KEY, mode)
    } catch {
      // режим просто не запомнится
    }
  }

  const removeTransaction = async (transaction: PortfolioTransaction): Promise<void> => {
    if (!window.confirm(`Удалить ${transaction.side === 'buy' ? 'покупку' : 'продажу'} ${transaction.symbol.replace(/USDT$/, '')}?`)) {
      return
    }
    try {
      const updated = await window.api.portfolio.remove(transaction.id)
      setTransactions(updated)
      showToast('Операция удалена', 'success')
    } catch (removeError) {
      showToast(cleanError(removeError), 'error')
    }
  }

  const clearPortfolio = async (): Promise<void> => {
    if (transactions.length === 0) {
      return
    }
    if (!window.confirm('Удалить все операции из портфеля? Это действие нельзя отменить.')) {
      return
    }
    try {
      await window.api.portfolio.clear()
      setTransactions([])
      setPrices({})
      showToast('Портфель очищен', 'success')
    } catch (clearError) {
      showToast(cleanError(clearError), 'error')
    }
  }

  const refreshAll = async (): Promise<void> => {
    setPricesLoading(true)
    try {
      const list = await loadTransactions()
      const symbols = [...new Set(list.map((transaction) => transaction.symbol))]
      if (symbols.length > 0) {
        const result = await window.api.market.getPrices(symbols)
        setPrices(result)
      }
      await onRefreshRate()
    } catch (refreshError) {
      showToast(cleanError(refreshError), 'error')
    } finally {
      setPricesLoading(false)
    }
  }

  return (
    <div className="portfolio-page">
      <div className="portfolio-header">
        <div>
          <div className="portfolio-title">
            <Wallet size={21} />
            <h1>Портфель</h1>
          </div>
          <p>
            {viewMode === 'simple' ? 'Активы и количество' : 'Учёт покупок и продаж в рублях'}
            {viewMode === 'detailed' ? (
              <span className="portfolio-rate">
                {hasRate
                  ? `Курс USDT/RUB: ${formatRub(rubRate!.rate, 2)}`
                  : 'Курс USDT/RUB пока недоступен'}
                {rubRate ? ` · ${rubRate.source}` : ''}
                {rubRate?.stale ? ' · кэш' : ''}
              </span>
            ) : null}
          </p>
        </div>
        <div className="portfolio-actions">
          <div className="segmented portfolio-view-toggle">
            <button
              className={viewMode === 'simple' ? 'active' : ''}
              onClick={() => switchViewMode('simple')}
            >
              Простой
            </button>
            <button
              className={viewMode === 'detailed' ? 'active' : ''}
              onClick={() => switchViewMode('detailed')}
            >
              Подробный
            </button>
          </div>
          {viewMode === 'detailed' ? (
            <button className="icon-button" onClick={() => void refreshAll()} title="Обновить цены и курс">
              <RefreshCw size={17} className={pricesLoading ? 'spin' : ''} />
            </button>
          ) : null}
          <button className="secondary-button" onClick={() => openEditor('buy')}>
            <Plus size={15} />
            Покупка
          </button>
          <button className="primary-button" onClick={() => openEditor('sell')}>
            <Minus size={15} />
            Продажа
          </button>
        </div>
      </div>

      <div className="portfolio-content">
        {viewMode === 'detailed' && !hasRate ? (
          <div className="portfolio-rate-warning">
            <Info size={16} />
            <span>Курс рубля временно недоступен. Рублёвая стоимость и нереализованный результат обновятся автоматически.</span>
            <button className="text-button" onClick={() => void onRefreshRate()}>
              <RefreshCw size={13} /> Обновить курс
            </button>
          </div>
        ) : null}

        {viewMode === 'detailed' ? (
          <div className="portfolio-summary">
            <SummaryCard
              icon={<Coins size={18} />}
              label="Стоимость портфеля"
              value={hasRate ? formatRub(summary.totalValueRub) : '—'}
              hint={`${summary.positions.filter((position) => position.quantity > 0).length} поз.`}
            />
            <SummaryCard
              icon={<CircleDollarSign size={18} />}
              label="Вложено в покупки"
              value={formatRub(summary.totalInvestedRub)}
              hint={`${transactions.filter((transaction) => transaction.side === 'buy').length} операций`}
            />
            <SummaryCard
              icon={<ArrowUpRight size={18} />}
              label="Получено от продаж"
              value={formatRub(summary.totalSoldRub)}
              hint={`${transactions.filter((transaction) => transaction.side === 'sell').length} операций`}
            />
            <SummaryCard
              icon={summary.totalPnlRub >= 0 ? <TrendingUp size={18} /> : <TrendingDown size={18} />}
              label="Общий результат"
              value={hasRate ? formatRub(summary.totalPnlRub) : '—'}
              hint={
                hasRate
                  ? `${summary.totalPnlRub >= 0 ? '+' : ''}${summary.roiPercent.toFixed(2).replace('.', ',')}% · реализовано ${formatRub(
                      summary.realizedPnlRub
                    )}`
                  : 'Нужен курс рубля'
              }
              className={hasRate ? totalResultClass : ''}
            />
          </div>
        ) : null}

        {loading ? (
          <div className="portfolio-loading">
            <Loader2 size={22} className="spin" />
            <span>Загружаю портфель…</span>
          </div>
        ) : error ? (
          <div className="empty-state">
            <Wallet size={30} />
            <h3>Не удалось загрузить портфель</h3>
            <p>{error}</p>
            <button className="secondary-button" onClick={() => void refreshAll()}>
              <RefreshCw size={15} /> Повторить
            </button>
          </div>
        ) : viewMode === 'simple' ? (
          <SimpleAssetsView
            positions={summary.positions}
            hasTransactions={transactions.length > 0}
            onBuy={() => openEditor('buy')}
            onSell={() => openEditor('sell')}
          />
        ) : transactions.length === 0 ? (
          <div className="portfolio-empty">
            <div className="portfolio-empty-icon">
              <Wallet size={30} />
            </div>
            <h3>Портфель пока пуст</h3>
            <p>Добавь покупку: укажи количество крипты и сколько рублей за неё заплатил. Когда будешь продавать — добавь продажу.</p>
            <div className="portfolio-empty-actions">
              <button className="primary-button" onClick={() => openEditor('buy')}>
                <Plus size={15} /> Добавить покупку
              </button>
              <button className="secondary-button" onClick={() => openEditor('sell')}>
                <Minus size={15} /> Добавить продажу
              </button>
            </div>
          </div>
        ) : (
          <>
            <section className="portfolio-panel">
              <div className="portfolio-panel-header">
                <div>
                  <h2>Позиции</h2>
                  <p>Средняя цена покупки и текущая стоимость · результат по средней цене</p>
                </div>
                {pricesLoading ? <Loader2 size={15} className="spin muted-text" /> : null}
              </div>

              <div className="portfolio-table positions-table">
                <div className="portfolio-table-head">
                  <span>Монета</span>
                  <span>Количество</span>
                  <span>Средняя цена</span>
                  <span>Текущая цена</span>
                  <span>Стоимость</span>
                  <span>Результат</span>
                </div>
                {summary.positions.map((position) => (
                  <div className="portfolio-table-row" key={position.symbol}>
                    <div className="portfolio-asset">
                      <span className="coin-badge">{position.baseAsset.slice(0, 1)}</span>
                      <div>
                        <strong>{position.baseAsset}</strong>
                        <small>/USDT</small>
                      </div>
                    </div>
                    <div className="cell-stack">
                      <span>{formatQuantity(position.quantity)}</span>
                      <small>
                        куплено {formatQuantity(position.boughtAmount)}
                        {position.soldAmount > 0 ? ` · продано ${formatQuantity(position.soldAmount)}` : ''}
                      </small>
                    </div>
                    <div className="cell-stack">
                      <span>{formatRub(position.avgBuyPriceRub, 2)}</span>
                      <small>за 1 {position.baseAsset}</small>
                    </div>
                    <div className="cell-stack">
                      {position.hasPrice ? (
                        <>
                          <span>{formatRubPrice(position.currentPriceRub ?? 0)}</span>
                          <small>
                            {formatPrice(position.currentPriceUsdt ?? 0, (position.currentPriceUsdt ?? 0) < 1 ? 4 : 2)} USDT
                          </small>
                        </>
                      ) : (
                        <span className="muted-text">Нет цены</span>
                      )}
                    </div>
                    <div className="cell-stack">
                      <span>{position.hasPrice ? formatRub(position.currentValueRub) : '—'}</span>
                      <small>осталось {formatQuantity(position.quantity)}</small>
                    </div>
                    <div className="cell-stack">
                      <span className={position.totalPnlRub >= 0 ? 'positive' : 'negative'}>
                        {formatRub(position.totalPnlRub)}
                      </span>
                      <small className={position.totalPnlRub >= 0 ? 'positive' : 'negative'}>
                        {position.totalPnlRub >= 0 ? '+' : ''}
                        {position.roiPercent.toFixed(2).replace('.', ',')}%
                        {position.realizedPnlRub !== 0 ? ` · реализ. ${formatRub(position.realizedPnlRub)}` : ''}
                      </small>
                    </div>
                  </div>
                ))}
                <div className="portfolio-table-row total-row">
                  <div className="portfolio-asset">
                    <span className="coin-badge total">Σ</span>
                    <strong>Итого</strong>
                  </div>
                  <span />
                  <span />
                  <span />
                  <span>{hasRate ? formatRub(summary.totalValueRub) : '—'}</span>
                  <span className={summary.totalPnlRub >= 0 ? 'positive' : 'negative'}>
                    {hasRate ? formatRub(summary.totalPnlRub) : '—'}
                  </span>
                </div>
              </div>
            </section>

            <section className="portfolio-panel">
              <div className="portfolio-panel-header">
                <div>
                  <h2>Операции</h2>
                  <p className="muted-text">
                    {transactions.length} записей · курс USDT/RUB {hasRate ? formatRub(rubRate!.rate, 2) : '—'}
                  </p>
                </div>
                <button className="ghost-button danger" onClick={() => void clearPortfolio()}>
                  <Trash2 size={14} /> Очистить
                </button>
              </div>

              <div className="portfolio-table transactions-table">
                <div className="portfolio-table-head">
                  <span>Дата</span>
                  <span>Операция</span>
                  <span>Монета</span>
                  <span>Количество</span>
                  <span>Сумма ₽</span>
                  <span>Цена ₽</span>
                  <span />
                </div>
                {transactions.map((transaction) => (
                  <div className="portfolio-table-row" key={transaction.id}>
                    <span className="cell-date">
                      {new Date(transaction.date).toLocaleDateString('ru-RU', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric'
                      })}
                    </span>
                    <span>
                      <span className={`side-badge ${transaction.side}`}>
                        {transaction.side === 'buy' ? <ArrowDownRight size={11} /> : <ArrowUpRight size={11} />}
                        {transaction.side === 'buy' ? 'Покупка' : 'Продажа'}
                      </span>
                    </span>
                    <span className="cell-symbol">{transaction.symbol.replace(/USDT$/, '')}</span>
                    <span className="cell-number">{formatQuantity(transaction.amount)}</span>
                    <span className="cell-number">{formatRub(transaction.rubAmount, 2)}</span>
                    <span className="cell-number">{formatRub(transaction.rubAmount / transaction.amount, 2)}</span>
                    <button
                      className="icon-button danger"
                      onClick={() => void removeTransaction(transaction)}
                      title="Удалить операцию"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>

      <TransactionModal
        open={editorOpen}
        initialSide={editorSide}
        rubRate={rubRate}
        transactions={transactions}
        prices={prices}
        onClose={() => setEditorOpen(false)}
        onSaved={(list) => {
          setTransactions(list)
          setEditorOpen(false)
          showToast('Операция добавлена', 'success')
        }}
      />
    </div>
  )
}

function SimpleAssetsView({
  positions,
  hasTransactions,
  onBuy,
  onSell
}: {
  positions: PortfolioPosition[]
  hasTransactions: boolean
  onBuy: () => void
  onSell: () => void
}): React.JSX.Element {
  const assets = positions
    .filter((position) => position.quantity > 1e-12)
    .sort((a, b) => a.baseAsset.localeCompare(b.baseAsset))

  return (
    <div className="portfolio-simple">
      <div className="simple-panel-header">
        <div>
          <h2>Активы</h2>
          <p>Крипта и её количество в портфеле</p>
        </div>
        <span className="count-badge">{assets.length}</span>
      </div>

      {assets.length === 0 ? (
        <div className="simple-empty">
          <div className="portfolio-empty-icon">
            <Wallet size={28} />
          </div>
          <h3>{hasTransactions ? 'Активов нет' : 'Портфель пока пуст'}</h3>
          <p>
            {hasTransactions
              ? 'Все позиции проданы. Добавь новую покупку, чтобы увидеть активы.'
              : 'Добавь покупку — в простом режиме появятся монеты и их количество.'}
          </p>
          <div className="portfolio-empty-actions">
            <button className="primary-button" onClick={onBuy}>
              <Plus size={15} /> Добавить покупку
            </button>
            <button className="secondary-button" onClick={onSell}>
              <Minus size={15} /> Добавить продажу
            </button>
          </div>
        </div>
      ) : (
        <div className="simple-asset-list">
          {assets.map((position) => (
            <div className="simple-asset-row" key={position.symbol}>
              <div className="simple-asset-name">
                <span className="coin-badge">{position.baseAsset.slice(0, 1)}</span>
                <div>
                  <strong>{position.baseAsset}</strong>
                  <small>/USDT</small>
                </div>
              </div>
              <div className="simple-asset-qty">
                <strong>{formatQuantity(position.quantity)}</strong>
                <small>{position.baseAsset}</small>
              </div>
            </div>
          ))}
        </div>
      )}

      {assets.length > 0 ? (
        <p className="simple-note">
          Показаны остатки после покупок и продаж. Цены, прибыль и операции — в режиме «Подробный».
        </p>
      ) : null}
    </div>
  )
}

function SummaryCard({
  icon,
  label,
  value,
  hint,
  className = ''
}: {
  icon: React.JSX.Element
  label: string
  value: string
  hint: string
  className?: string
}): React.JSX.Element {
  return (
    <div className="summary-card">
      <div className="summary-card-top">
        <span className="summary-icon">{icon}</span>
        <span>{label}</span>
      </div>
      <strong className={className}>{value}</strong>
      <small>{hint}</small>
    </div>
  )
}

function TransactionModal({
  open,
  initialSide,
  rubRate,
  transactions,
  prices,
  onClose,
  onSaved
}: {
  open: boolean
  initialSide: PortfolioSide
  rubRate: UsdtRubRate | null
  transactions: PortfolioTransaction[]
  prices: Record<string, SymbolInfo>
  onClose: () => void
  onSaved: (list: PortfolioTransaction[]) => void
}): React.JSX.Element | null {
  const { showToast } = useToast()
  const [side, setSide] = useState<PortfolioSide>(initialSide)
  const [symbolInfo, setSymbolInfo] = useState<SymbolInfo | null>(null)
  const [amount, setAmount] = useState('')
  const [rubAmount, setRubAmount] = useState('')
  const [date, setDate] = useState(todayInputValue())
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [pickerOpen, setPickerOpen] = useState(false)

  useEffect(() => {
    if (!open) {
      return
    }
    setSide(initialSide)
    setSymbolInfo(null)
    setAmount('')
    setRubAmount('')
    setDate(todayInputValue())
    setNote('')
    setError(null)
    setSaving(false)
    setPickerOpen(false)
  }, [open, initialSide])

  if (!open) {
    return null
  }

  const available = symbolInfo
    ? transactions.reduce((total, transaction) => {
        if (transaction.symbol !== symbolInfo.symbol) {
          return total
        }
        return total + (transaction.side === 'buy' ? transaction.amount : -transaction.amount)
      }, 0)
    : 0

  const parsedAmount = parseNumber(amount)
  const parsedRub = parseNumber(rubAmount)
  const unitPrice = parsedAmount > 0 && parsedRub > 0 ? parsedRub / parsedAmount : 0
  const currentPriceRub =
    symbolInfo && rubRate ? (prices[symbolInfo.symbol]?.lastPrice ?? symbolInfo.lastPrice) * rubRate.rate : 0

  const fillCurrentPrice = (): void => {
    if (parsedAmount > 0 && currentPriceRub > 0) {
      setRubAmount(String(Math.round(parsedAmount * currentPriceRub * 100) / 100))
    }
  }

  const fillSellAll = (): void => {
    if (available <= 0) {
      return
    }
    setAmount(String(available))
    if (currentPriceRub > 0) {
      setRubAmount(String(Math.round(available * currentPriceRub * 100) / 100))
    }
  }

  const submit = async (): Promise<void> => {
    setError(null)
    if (!symbolInfo) {
      setError('Выбери монету')
      return
    }
    if (!(parsedAmount > 0)) {
      setError('Укажи количество крипты больше нуля')
      return
    }
    if (!(parsedRub > 0)) {
      setError(side === 'buy' ? 'Укажи, сколько рублей потрачено' : 'Укажи, сколько рублей получено')
      return
    }
    if (side === 'sell' && parsedAmount > available + 1e-9) {
      setError(`Недостаточно ${symbolInfo.baseAsset}: доступно ${formatQuantity(available)}`)
      return
    }
    const dateValue = new Date(`${date}T12:00:00`).getTime()
    const input: PortfolioAddInput = {
      symbol: symbolInfo.symbol,
      side,
      amount: parsedAmount,
      rubAmount: parsedRub,
      date: Number.isFinite(dateValue) ? dateValue : Date.now(),
      note: note.trim() || undefined
    }
    setSaving(true)
    try {
      const updated = await window.api.portfolio.add(input)
      onSaved(updated)
    } catch (saveError) {
      setError(cleanError(saveError))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Modal open={open} title="Новая операция" subtitle="Покупка или продажа крипты за рубли" onClose={onClose} size="medium">
        <div className="segmented transaction-side">
          <button className={side === 'buy' ? 'active' : ''} onClick={() => setSide('buy')}>
            <ArrowDownRight size={14} /> Покупка
          </button>
          <button className={side === 'sell' ? 'active' : ''} onClick={() => setSide('sell')}>
            <ArrowUpRight size={14} /> Продажа
          </button>
        </div>

        <button className="coin-select-button" onClick={() => setPickerOpen(true)}>
          {symbolInfo ? (
            <>
              <span className="coin-badge">{symbolInfo.baseAsset.slice(0, 1)}</span>
              <span>
                <strong>{symbolInfo.baseAsset}</strong>
                <small>/{symbolInfo.quoteAsset}</small>
              </span>
              <span className="coin-select-price">
                {formatPrice(symbolInfo.lastPrice, symbolInfo.pricePrecision)} USDT
                {rubRate ? <small>{formatRubPrice(symbolInfo.lastPrice * rubRate.rate)}</small> : null}
              </span>
            </>
          ) : (
            <>
              <span className="coin-badge">?</span>
              <span>
                <strong>Выбрать монету</strong>
                <small>Поиск по всем парам к USDT</small>
              </span>
            </>
          )}
        </button>

        {side === 'sell' && symbolInfo ? (
          <div className="available-amount">
            <span>
              Доступно к продаже: <strong>{formatQuantity(available)} {symbolInfo.baseAsset}</strong>
            </span>
            <button className="text-button" onClick={fillSellAll} disabled={available <= 0}>
              Продать всё
            </button>
          </div>
        ) : null}

        <div className="transaction-fields">
          <label className="field">
            <span>Количество {symbolInfo?.baseAsset ?? 'крипты'}</span>
            <input
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              inputMode="decimal"
              placeholder="0,00"
            />
          </label>
          <label className="field">
            <span>{side === 'buy' ? 'Потрачено рублей' : 'Получено рублей'}</span>
            <div className="input-with-suffix">
              <input
                value={rubAmount}
                onChange={(event) => setRubAmount(event.target.value)}
                inputMode="decimal"
                placeholder="0,00"
              />
              <span>₽</span>
              <button type="button" className="fill-price-button" onClick={fillCurrentPrice} title="Подставить по текущей цене">
                <RefreshCw size={12} />
              </button>
            </div>
          </label>
        </div>

        {unitPrice > 0 ? (
          <div className="transaction-calc">
            Цена: <strong>{formatRub(unitPrice, 2)}</strong> за 1 {symbolInfo?.baseAsset}
          </div>
        ) : null}

        <div className="transaction-fields">
          <label className="field">
            <span>Дата</span>
            <div className="input-with-icon">
              <CalendarDays size={15} />
              <input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
            </div>
          </label>
          <label className="field">
            <span>Комментарий</span>
            <input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Необязательно" />
          </label>
        </div>

        {error ? <div className="inline-error">{error}</div> : null}

        <p className="hint-text">
          В сумме в рублях указывай реально потраченные или полученные деньги. Комиссии можно включить в эту сумму.
        </p>

        <div className="button-row transaction-actions">
          <button className="primary-button" onClick={() => void submit()} disabled={saving}>
            {saving ? <Loader2 size={15} className="spin" /> : side === 'buy' ? <Plus size={15} /> : <Minus size={15} />}
            {side === 'buy' ? 'Добавить покупку' : 'Добавить продажу'}
          </button>
          <button className="secondary-button" onClick={onClose}>
            Отмена
          </button>
        </div>
      </Modal>

      <SymbolPicker
        open={pickerOpen}
        currentSymbol={symbolInfo?.symbol ?? ''}
        favorites={[]}
        rubRate={rubRate}
        title="Выбор монеты"
        subtitle="Все спотовые пары к USDT"
        onSelect={(info) => {
          setSymbolInfo(info)
          setPickerOpen(false)
          setError(null)
        }}
        onClose={() => setPickerOpen(false)}
      />
    </>
  )
}

function todayInputValue(): string {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 10)
}

function parseNumber(value: string): number {
  const normalized = value.replace(/\s/g, '').replace(',', '.')
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? parsed : 0
}

function cleanError(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  return text
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim()
}
