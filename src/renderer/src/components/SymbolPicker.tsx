import { useEffect, useMemo, useRef, useState } from 'react'
import { Loader2, Search, Star, StarOff } from 'lucide-react'
import type { SymbolInfo, UsdtRubRate } from '@shared/types'
import { formatCompact, formatPercent, formatPrice, formatRubPrice } from '../utils/format'
import { Modal } from './Modal'

interface SymbolPickerProps {
  open: boolean
  currentSymbol: string
  favorites: string[]
  rubRate?: UsdtRubRate | null
  title?: string
  subtitle?: string
  onSelect: (symbol: SymbolInfo) => void
  onToggleFavorite?: (symbol: string) => void
  onClose: () => void
}

export function SymbolPicker({
  open,
  currentSymbol,
  favorites,
  rubRate,
  title = 'Выбор пары',
  subtitle = 'Все спотовые пары к USDT',
  onSelect,
  onToggleFavorite,
  onClose
}: SymbolPickerProps): React.JSX.Element {
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [results, setResults] = useState<SymbolInfo[]>([])
  const [top, setTop] = useState<SymbolInfo[]>([])
  const [favoriteInfos, setFavoriteInfos] = useState<SymbolInfo[]>([])
  const loadId = useRef(0)
  const searchId = useRef(0)
  const favoritesRef = useRef(favorites)
  favoritesRef.current = favorites

  useEffect(() => {
    if (!open) {
      return
    }
    setSearch('')
    setError(null)
    setLoading(true)
    const id = ++loadId.current
    void (async () => {
      try {
        const [topList, favoriteList] = await Promise.all([
          window.api.market.getSymbols({ limit: 150 }),
          Promise.allSettled(favoritesRef.current.map((symbol) => window.api.market.getSymbolInfo(symbol)))
        ])
        if (id !== loadId.current) {
          return
        }
        setTop(topList)
        setFavoriteInfos(
          favoriteList
            .filter((entry): entry is PromiseFulfilledResult<SymbolInfo> => entry.status === 'fulfilled')
            .map((entry) => entry.value)
        )
      } catch (loadError) {
        if (id === loadId.current) {
          setError(loadError instanceof Error ? loadError.message : String(loadError))
        }
      } finally {
        if (id === loadId.current) {
          setLoading(false)
        }
      }
    })()
    // Список перезагружается только при открытии окна.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  useEffect(() => {
    if (!open) {
      return
    }
    const trimmed = search.trim()
    if (!trimmed) {
      searchId.current += 1
      setResults([])
      setError(null)
      return
    }
    setLoading(true)
    const timer = window.setTimeout(() => {
      const id = ++searchId.current
      setError(null)
      void window.api.market
        .getSymbols({ search: trimmed, limit: 80 })
        .then((list) => {
          if (id === searchId.current) {
            setResults(list)
          }
        })
        .catch((loadError) => {
          if (id === searchId.current) {
            setError(loadError instanceof Error ? loadError.message : String(loadError))
          }
        })
        .finally(() => {
          if (id === searchId.current) {
            setLoading(false)
          }
        })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [search, open])

  const showingSearch = search.trim().length > 0
  const list = useMemo(() => {
    if (showingSearch) {
      return results
    }
    const favoriteSet = new Set(favorites)
    const merged = [...favoriteInfos, ...top.filter((item) => !favoriteSet.has(item.symbol))]
    return merged
  }, [showingSearch, results, favoriteInfos, top, favorites])

  const showStars = Boolean(onToggleFavorite)
  const renderRow = (item: SymbolInfo): React.JSX.Element => {
    const isFavorite = favorites.includes(item.symbol)
    const isCurrent = item.symbol === currentSymbol
    return (
      <div
        key={item.symbol}
        className={`symbol-row ${isCurrent ? 'current' : ''} ${showStars ? '' : 'no-stars'}`}
        role="button"
        tabIndex={0}
        onClick={() => onSelect(item)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            onSelect(item)
          }
        }}
      >
        <div className="symbol-main">
          <div className="symbol-name">
            <strong>{item.baseAsset}</strong>
            <span>/{item.quoteAsset}</span>
          </div>
          <div className="symbol-meta">
            <span className="source-dot" data-source={item.source} />
            {item.source === 'bybit' ? 'Bybit' : 'Binance'}
            <span className="dot-separator">·</span>
            {formatCompact(item.volume24h)} USDT
          </div>
        </div>
        <div className="symbol-price">
          <span>{formatPrice(item.lastPrice, item.pricePrecision)}</span>
          {rubRate ? (
            <small className="symbol-rub">{formatRubPrice(item.lastPrice * rubRate.rate)}</small>
          ) : null}
          <small className={item.change24h >= 0 ? 'positive' : 'negative'}>{formatPercent(item.change24h)}</small>
        </div>
        {showStars ? (
          <button
            className={`star-button ${isFavorite ? 'active' : ''}`}
            onClick={(event) => {
              event.stopPropagation()
              onToggleFavorite?.(item.symbol)
            }}
            title={isFavorite ? 'Убрать из избранного' : 'Добавить в избранное'}
          >
            {isFavorite ? <Star size={16} fill="currentColor" /> : <StarOff size={16} />}
          </button>
        ) : null}
      </div>
    )
  }

  const favoriteVisible = showingSearch
    ? list.filter((item) => favorites.includes(item.symbol))
    : favoriteInfos
  const otherVisible = showingSearch ? list.filter((item) => !favorites.includes(item.symbol)) : list.filter((item) => !favorites.includes(item.symbol))

  return (
    <Modal open={open} title={title} subtitle={subtitle} onClose={onClose} size="medium" className="symbol-modal">
      <div className="search-field">
        <Search size={16} />
        <input
          autoFocus
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && list[0]) {
              onSelect(list[0])
            }
          }}
          placeholder="Поиск: BTC, ETH, SOL…"
        />
        {loading ? <Loader2 size={16} className="spin" /> : null}
      </div>

      {error ? <div className="inline-error">{error}</div> : null}

      <div className="symbol-list">
        {showingSearch ? (
          <>
            <div className="list-label">Результаты поиска</div>
            {list.map(renderRow)}
          </>
        ) : (
          <>
            {favoriteVisible.length > 0 ? <div className="list-label">Избранное</div> : null}
            {favoriteVisible.map(renderRow)}
            <div className="list-label">Топ по объёму</div>
            {otherVisible.map(renderRow)}
          </>
        )}
        {!loading && list.length === 0 && !error ? (
          <div className="empty-state small">
            <p>{showingSearch ? 'Пара не найдена' : 'Список пока пуст'}</p>
          </div>
        ) : null}
      </div>
    </Modal>
  )
}
