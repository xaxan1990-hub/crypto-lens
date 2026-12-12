import { useEffect, useRef, useState } from 'react'
import {
  ArrowUpRight,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock3,
  Loader2,
  Newspaper,
  RefreshCw,
  Search,
  Sparkles,
  X
} from 'lucide-react'
import type { NewsItem, NewsListResult, NewsProgress, NewsSourceStat } from '@shared/types'
import { formatDate, formatNewsTime } from '../utils/format'
import { useToast } from '../components/Toast'

const PAGE_SIZE = 30

export function NewsPage(): React.JSX.Element {
  const { showToast } = useToast()
  const [items, setItems] = useState<NewsItem[]>([])
  const [sources, setSources] = useState<NewsSourceStat[]>([])
  const [total, setTotal] = useState(0)
  const [unread, setUnread] = useState(0)
  const [lastUpdated, setLastUpdated] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sourceId, setSourceId] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [unreadOnly, setUnreadOnly] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [progress, setProgress] = useState<NewsProgress | null>(null)
  const [doneMessage, setDoneMessage] = useState<string | null>(null)

  const pageRef = useRef(0)
  const requestId = useRef(0)
  const quietTimer = useRef<number | null>(null)
  const doneTimer = useRef<number | null>(null)
  const filtersRef = useRef({ sourceId, search: debouncedSearch, unreadOnly })
  filtersRef.current = { sourceId, search: debouncedSearch, unreadOnly }
  const quietRef = useRef<(() => void) | null>(null)
  const quietRefreshRef = useRef<(() => Promise<void>) | null>(null)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 320)
    return () => window.clearTimeout(timer)
  }, [search])

  const fetchList = async (page: number, filters: { sourceId: string; search: string; unreadOnly: boolean }): Promise<NewsListResult> => {
    return window.api.news.list({
      page,
      pageSize: PAGE_SIZE,
      sourceId: filters.sourceId || undefined,
      search: filters.search || undefined,
      unreadOnly: filters.unreadOnly
    })
  }

  const loadFirst = async (): Promise<void> => {
    const id = ++requestId.current
    setLoading(true)
    setError(null)
    pageRef.current = 0
    try {
      const result = await fetchList(0, filtersRef.current)
      if (id !== requestId.current) {
        return
      }
      setItems(result.items)
      setSources(result.sources)
      setTotal(result.total)
      setUnread(result.unread)
      setLastUpdated(result.lastUpdated)
      pageRef.current = 1
    } catch (loadError) {
      if (id === requestId.current) {
        setError(cleanError(loadError))
      }
    } finally {
      if (id === requestId.current) {
        setLoading(false)
      }
    }
  }

  const loadMore = async (): Promise<void> => {
    if (loadingMore || items.length >= total) {
      return
    }
    const id = ++requestId.current
    setLoadingMore(true)
    try {
      const result = await fetchList(pageRef.current, filtersRef.current)
      if (id !== requestId.current) {
        return
      }
      setItems((current) => {
        const seen = new Set(current.map((item) => item.id))
        return [...current, ...result.items.filter((item) => !seen.has(item.id))]
      })
      setSources(result.sources)
      setTotal(result.total)
      setUnread(result.unread)
      setLastUpdated(result.lastUpdated)
      pageRef.current += 1
    } catch (loadError) {
      showToast(cleanError(loadError), 'error')
    } finally {
      if (id === requestId.current) {
        setLoadingMore(false)
      }
    }
  }

  const quietRefresh = async (): Promise<void> => {
    if (loading || loadingMore) {
      return
    }
    const id = requestId.current
    try {
      const result = await fetchList(0, filtersRef.current)
      if (id !== requestId.current) {
        return
      }
      setItems((current) => {
        const updated = new Map(result.items.map((item) => [item.id, item]))
        const existing = new Set(current.map((item) => item.id))
        const fresh = result.items.filter((item) => !existing.has(item.id))
        return [...fresh, ...current.map((item) => updated.get(item.id) ?? item)]
      })
      setSources(result.sources)
      setTotal(result.total)
      setUnread(result.unread)
      setLastUpdated(result.lastUpdated)
    } catch {
      // тихое обновление не мешает чтению
    }
  }
  quietRefreshRef.current = quietRefresh
  quietRef.current = () => {
    if (quietTimer.current !== null) {
      window.clearTimeout(quietTimer.current)
    }
    quietTimer.current = window.setTimeout(() => {
      quietTimer.current = null
      void quietRefreshRef.current?.()
    }, 900)
  }

  useEffect(() => {
    void loadFirst()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceId, debouncedSearch, unreadOnly])

  useEffect(() => {
    const unsubscribeUpdated = window.api.news.onUpdated(() => {
      quietRef.current?.()
    })
    const unsubscribeProgress = window.api.news.onProgress((next) => {
      setProgress(next)
      if (next.phase === 'done') {
        setDoneMessage(next.message)
        if (doneTimer.current !== null) {
          window.clearTimeout(doneTimer.current)
        }
        doneTimer.current = window.setTimeout(() => {
          setDoneMessage(null)
          setProgress(null)
        }, 4500)
      } else {
        setDoneMessage(null)
      }
    })
    return () => {
      unsubscribeUpdated()
      unsubscribeProgress()
      if (quietTimer.current !== null) {
        window.clearTimeout(quietTimer.current)
      }
      if (doneTimer.current !== null) {
        window.clearTimeout(doneTimer.current)
      }
    }
  }, [])

  const manualRefresh = async (): Promise<void> => {
    try {
      const result = await window.api.news.refresh()
      if (result.errors.length > 0) {
        showToast(`Обновлено, но ${result.errors.length} источников недоступны`, 'error', 6000)
      } else {
        showToast(result.added > 0 ? `Добавлено новостей: ${result.added}` : 'Новых новостей нет', 'success')
      }
    } catch (refreshError) {
      showToast(cleanError(refreshError), 'error')
    }
  }

  const markAllRead = async (): Promise<void> => {
    try {
      await window.api.news.markAllRead()
      setItems((current) => current.map((item) => ({ ...item, read: true })))
      setUnread(0)
    } catch (readError) {
      showToast(cleanError(readError), 'error')
    }
  }

  const openItem = async (item: NewsItem): Promise<void> => {
    if (!item.read) {
      setItems((current) => current.map((entry) => (entry.id === item.id ? { ...entry, read: true } : entry)))
      setUnread((current) => Math.max(0, current - 1))
      try {
        await window.api.news.markRead(item.id, true)
      } catch {
        // ignore
      }
    }
    try {
      await window.api.news.openExternal(item.url)
    } catch (openError) {
      showToast(cleanError(openError), 'error')
    }
  }

  const toggleOriginal = (id: string): void => {
    setExpanded((current) => {
      const next = new Set(current)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const refreshing = progress?.phase === 'fetching' || progress?.phase === 'translating'
  const progressPercent = progress && progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0

  return (
    <div className="news-page">
      <div className="news-header">
        <div className="news-title-row">
          <div>
            <h1>Новости</h1>
            <p>
              {lastUpdated ? `Обновлено: ${formatDate(lastUpdated)}` : 'Загрузка новостей…'}
              {unread > 0 ? <span className="unread-inline">{unread} непрочитанных</span> : null}
            </p>
          </div>
          <div className="news-actions">
            {unread > 0 ? (
              <button className="ghost-button" onClick={() => void markAllRead()} title="Отметить всё прочитанным">
                <CheckCheck size={16} />
                Прочитать всё
              </button>
            ) : null}
            <button className="secondary-button" onClick={() => void manualRefresh()} disabled={refreshing}>
              <RefreshCw size={16} className={refreshing ? 'spin' : ''} />
              Обновить
            </button>
          </div>
        </div>

        <div className="news-filters">
          <div className="search-field news-search">
            <Search size={16} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Поиск по новостям" />
            {search ? (
              <button className="search-clear" onClick={() => setSearch('')} aria-label="Очистить">
                <X size={14} />
              </button>
            ) : null}
          </div>
          <button
            className={`filter-toggle ${unreadOnly ? 'active' : ''}`}
            onClick={() => setUnreadOnly((value) => !value)}
          >
            <Circle size={9} fill="currentColor" />
            Непрочитанные
          </button>
        </div>

        <div className="source-chips">
          <button className={`source-chip ${sourceId === '' ? 'active' : ''}`} onClick={() => setSourceId('')}>
            Все
          </button>
          {sources.map((source) => (
            <button
              key={source.id}
              className={`source-chip ${sourceId === source.id ? 'active' : ''}`}
              onClick={() => setSourceId(sourceId === source.id ? '' : source.id)}
              style={{ '--chip-color': source.color } as React.CSSProperties}
            >
              <span className="chip-dot" />
              {source.name}
              <span className="chip-count">{source.count}</span>
            </button>
          ))}
        </div>

        {refreshing || doneMessage ? (
          <div className={`news-progress ${doneMessage ? 'done' : ''}`}>
            <div className="news-progress-top">
              <span>
                {progress?.phase === 'translating' ? <Sparkles size={14} /> : <RefreshCw size={14} className={refreshing ? 'spin' : ''} />}
                {doneMessage ?? progress?.message ?? 'Обновляю…'}
              </span>
              {refreshing ? <span>{progressPercent}%</span> : null}
            </div>
            {refreshing ? (
              <div className="progress-track slim">
                <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="news-feed">
        {loading ? (
          <div className="news-loading">
            <Loader2 size={24} className="spin" />
            <span>Загружаю новости…</span>
          </div>
        ) : error ? (
          <div className="empty-state">
            <Newspaper size={32} />
            <h3>Не удалось загрузить новости</h3>
            <p>{error}</p>
            <button className="secondary-button" onClick={() => void loadFirst()}>
              <RefreshCw size={15} /> Повторить
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            <Newspaper size={32} />
            <h3>Новостей пока нет</h3>
            <p>Нажми «Обновить», чтобы загрузить материалы.</p>
            <button className="secondary-button" onClick={() => void manualRefresh()}>
              <RefreshCw size={15} /> Обновить
            </button>
          </div>
        ) : (
          <>
            <div className="news-list">
              {items.map((item) => (
                <NewsCard
                  key={item.id}
                  item={item}
                  expanded={expanded.has(item.id)}
                  onOpen={() => void openItem(item)}
                  onToggleOriginal={() => toggleOriginal(item.id)}
                />
              ))}
            </div>
            {items.length < total ? (
              <div className="load-more-row">
                <button className="secondary-button" onClick={() => void loadMore()} disabled={loadingMore}>
                  {loadingMore ? <Loader2 size={15} className="spin" /> : <ChevronDown size={15} />}
                  Показать ещё
                  <span className="muted-text">{total - items.length}</span>
                </button>
              </div>
            ) : (
              <div className="feed-end">Это все новости за выбранный период</div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function NewsCard({
  item,
  expanded,
  onOpen,
  onToggleOriginal
}: {
  item: NewsItem
  expanded: boolean
  onOpen: () => void
  onToggleOriginal: () => void
}): React.JSX.Element {
  const [imageFailed, setImageFailed] = useState(false)
  const translated = item.lang === 'en'
  const showImage = Boolean(item.imageUrl) && !imageFailed
  const initials = item.sourceName
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 3)
    .toUpperCase()

  return (
    <article
      className={`news-card ${item.read ? 'read' : 'unread'}`}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          onOpen()
        }
      }}
      role="button"
      tabIndex={0}
    >
      <div className="news-thumb" style={{ '--source-color': item.sourceColor } as React.CSSProperties}>
        {showImage ? (
          <img src={item.imageUrl} alt="" loading="lazy" onError={() => setImageFailed(true)} />
        ) : (
          <span>{initials}</span>
        )}
      </div>

      <div className="news-card-body">
        <div className="news-meta">
          <span className="news-source" style={{ '--source-color': item.sourceColor } as React.CSSProperties}>
            <span className="source-dot" />
            {item.sourceName}
          </span>
          <span className="news-time">
            <Clock3 size={12} />
            {formatNewsTime(item.publishedAt)}
          </span>
          <TranslationBadge item={item} />
        </div>

        <h2 className="news-headline">{item.title}</h2>
        {item.summary ? <p className="news-summary">{item.summary}</p> : null}

        {expanded ? (
          <div className="news-original">
            <div className="original-label">Оригинал</div>
            <h4>{item.originalTitle}</h4>
            {item.originalSummary ? <p>{item.originalSummary}</p> : null}
          </div>
        ) : null}

        <div className="news-card-footer">
          <span className="open-link">
            <ArrowUpRight size={14} />
            Открыть оригинал
          </span>
          {translated ? (
            <button
              className="text-button"
              onClick={(event) => {
                event.stopPropagation()
                onToggleOriginal()
              }}
            >
              {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              {expanded ? 'Скрыть оригинал' : 'Показать оригинал'}
            </button>
          ) : null}
        </div>
      </div>
    </article>
  )
}

function TranslationBadge({ item }: { item: NewsItem }): React.JSX.Element {
  if (item.lang === 'ru') {
    return <span className="translation-badge original">Оригинал · RU</span>
  }
  if (item.translation === 'pending') {
    return (
      <span className="translation-badge pending">
        <Loader2 size={11} className="spin" />
        Переводится…
      </span>
    )
  }
  if (item.translation === 'ai') {
    return (
      <span className="translation-badge ai">
        <Sparkles size={11} />
        AI-перевод
      </span>
    )
  }
  if (item.translation === 'free') {
    return <span className="translation-badge free">Машинный перевод</span>
  }
  if (item.translation === 'error') {
    return (
      <span className="translation-badge error" title={item.translationNote}>
        Ошибка перевода
      </span>
    )
  }
  return <span className="translation-badge original">Оригинал</span>
}

function cleanError(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  return text
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim()
}
