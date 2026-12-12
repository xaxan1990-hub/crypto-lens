import { app, BrowserWindow } from 'electron'
import { join } from 'node:path'
import log from 'electron-log/main'
import type {
  NewsItem,
  NewsListResult,
  NewsProgress,
  NewsQuery,
  NewsRefreshResult,
  NewsSourceStat
} from '@shared/types'
import { JsonStore } from './json-store'
import { NEWS_SOURCES } from './news-sources'
import { fetchSourceItems } from './rss'
import { normalizeTitle } from './rss-utils'
import type { SettingsService } from './settings'
import type { TranslationService } from './translate'

interface NewsState {
  items: NewsItem[]
  lastUpdated: number | null
}

const MAX_ITEMS = 2500
const TITLE_DEDUPE_WINDOW = 48 * 3_600_000

export class NewsService {
  private readonly store = new JsonStore<NewsState>(join(app.getPath('userData'), 'news.json'), () => ({
    items: [],
    lastUpdated: null
  }))
  private refreshing = false
  private translating = false
  private refreshPromise: Promise<NewsRefreshResult> | null = null
  private translatePromise: Promise<void> | null = null
  private timer: NodeJS.Timeout | null = null
  private followUpTimer: NodeJS.Timeout | null = null

  constructor(
    private readonly settings: SettingsService,
    private readonly translator: TranslationService
  ) {}

  async start(): Promise<void> {
    await this.restartSchedule()
    void this.refresh().catch((error) => {
      log.warn('[news] Не удалось загрузить новости при запуске:', error)
    })
    const state = await this.store.get()
    if (state.items.some((item) => item.lang === 'en' && item.translation === 'pending')) {
      void this.translatePending()
    }
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    if (this.followUpTimer) {
      clearTimeout(this.followUpTimer)
      this.followUpTimer = null
    }
  }

  async restartSchedule(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    const stored = await this.settings.getStored()
    const interval = Math.min(120, Math.max(5, stored.newsIntervalMinutes)) * 60_000
    this.timer = setInterval(() => {
      void this.refresh().catch((error) => {
        log.warn('[news] Плановая загрузка не удалась:', error)
      })
    }, interval)
  }

  async list(query: NewsQuery = {}): Promise<NewsListResult> {
    const state = await this.store.get()
    const pageSize = Math.min(100, Math.max(10, Math.round(query.pageSize ?? 30)))
    const page = Math.max(0, Math.round(query.page ?? 0))
    const search = (query.search ?? '').trim().toLowerCase()
    const sourceId = query.sourceId?.trim()

    let filtered = state.items
    if (sourceId) {
      filtered = filtered.filter((item) => item.sourceId === sourceId)
    }
    if (query.unreadOnly) {
      filtered = filtered.filter((item) => !item.read)
    }
    if (search) {
      filtered = filtered.filter((item) => {
        return (
          item.title.toLowerCase().includes(search) ||
          item.originalTitle.toLowerCase().includes(search) ||
          item.summary.toLowerCase().includes(search) ||
          item.originalSummary.toLowerCase().includes(search) ||
          item.sourceName.toLowerCase().includes(search)
        )
      })
    }

    const counts = new Map<string, number>()
    for (const item of state.items) {
      counts.set(item.sourceId, (counts.get(item.sourceId) ?? 0) + 1)
    }
    const sources: NewsSourceStat[] = NEWS_SOURCES.map((source) => ({
      id: source.id,
      name: source.name,
      color: source.color,
      count: counts.get(source.id) ?? 0
    })).filter((source) => source.count > 0)

    return {
      items: filtered.slice(page * pageSize, page * pageSize + pageSize),
      total: filtered.length,
      sources,
      lastUpdated: state.lastUpdated,
      refreshing: this.refreshing,
      unread: state.items.filter((item) => !item.read).length
    }
  }

  async refresh(): Promise<NewsRefreshResult> {
    if (this.refreshPromise) {
      return this.refreshPromise
    }
    this.refreshPromise = this.doRefresh().finally(() => {
      this.refreshPromise = null
    })
    return this.refreshPromise
  }

  private async doRefresh(): Promise<NewsRefreshResult> {
    this.refreshing = true
    this.emit('news:updated')
    this.emitProgress({
      phase: 'fetching',
      current: 0,
      total: NEWS_SOURCES.length,
      message: 'Загружаю новости…'
    })

    const errors: Array<{ source: string; message: string }> = []
    const fetched: NewsItem[] = []
    let completed = 0

    const results = await Promise.allSettled(
      NEWS_SOURCES.map(async (source) => {
        try {
          return await fetchSourceItems(source)
        } finally {
          completed += 1
          this.emitProgress({
            phase: 'fetching',
            current: completed,
            total: NEWS_SOURCES.length,
            message: `Загружаю новости: ${completed}/${NEWS_SOURCES.length}`
          })
        }
      })
    )

    results.forEach((result, index) => {
      const source = NEWS_SOURCES[index]
      if (result.status === 'fulfilled') {
        fetched.push(...result.value)
      } else {
        const message = result.reason instanceof Error ? result.reason.message : String(result.reason)
        errors.push({ source: source.name, message })
        log.warn(`[news] Источник ${source.name} недоступен: ${message}`)
      }
    })

    let added = 0
    let lastUpdated: number | null = null
    if (results.some((result) => result.status === 'fulfilled')) {
      const now = Date.now()
      const next = await this.store.update((state) => {
        const existingIds = new Set(state.items.map((item) => item.id))
        const recentTitles = new Set(
          state.items
            .filter((item) => now - item.publishedAt < TITLE_DEDUPE_WINDOW)
            .map((item) => normalizeTitle(item.originalTitle))
        )
        const fresh: NewsItem[] = []
        for (const item of fetched.sort((a, b) => b.publishedAt - a.publishedAt)) {
          if (existingIds.has(item.id)) {
            continue
          }
          const titleKey = normalizeTitle(item.originalTitle)
          if (titleKey && recentTitles.has(titleKey)) {
            continue
          }
          existingIds.add(item.id)
          if (titleKey) {
            recentTitles.add(titleKey)
          }
          fresh.push({ ...item, fetchedAt: now })
        }
        added = fresh.length
        lastUpdated = Date.now()
        return {
          items: [...fresh, ...state.items]
            .sort((a, b) => b.publishedAt - a.publishedAt)
            .slice(0, MAX_ITEMS),
          lastUpdated
        }
      })

      this.refreshing = false
      this.emit('news:updated')
      this.emitProgress({
        phase: 'done',
        current: NEWS_SOURCES.length,
        total: NEWS_SOURCES.length,
        message: added > 0 ? `Добавлено новостей: ${added}` : 'Новых новостей нет'
      })

      if (added > 0) {
        void this.translatePending()
      }

      return {
        added,
        total: next.items.length,
        errors,
        lastUpdated: lastUpdated ?? Date.now()
      }
    }

    this.refreshing = false
    this.emit('news:updated')
    this.emitProgress({
      phase: 'done',
      current: 0,
      total: NEWS_SOURCES.length,
      message: 'Не удалось загрузить новости'
    })
    return {
      added: 0,
      total: (await this.store.get()).items.length,
      errors,
      lastUpdated: (await this.store.get()).lastUpdated ?? 0
    }
  }

  async markRead(id: string, read: boolean): Promise<void> {
    if (!id) {
      return
    }
    await this.store.update((state) => {
      const item = state.items.find((entry) => entry.id === id)
      if (item) {
        item.read = read
      }
    })
    this.emit('news:updated')
  }

  async markAllRead(): Promise<void> {
    await this.store.update((state) => {
      for (const item of state.items) {
        item.read = true
      }
    })
    this.emit('news:updated')
  }

  async retranslateAll(): Promise<void> {
    await this.store.update((state) => {
      for (const item of state.items) {
        if (item.lang === 'en') {
          item.translation = 'pending'
          item.title = item.originalTitle
          item.summary = item.originalSummary
          item.translationNote = undefined
        }
      }
    })
    this.emit('news:updated')
    void this.translatePending()
  }

  async translatePending(): Promise<void> {
    if (this.translating) {
      return this.translatePromise ?? Promise.resolve()
    }
    this.translating = true
    this.translatePromise = this.doTranslatePending().finally(() => {
      this.translating = false
      this.translatePromise = null
      void this.scheduleRemainingTranslation()
    })
    return this.translatePromise
  }

  private async scheduleRemainingTranslation(): Promise<void> {
    const state = await this.store.get()
    const hasPending = state.items.some((item) => item.lang === 'en' && item.translation === 'pending')
    if (!hasPending) {
      return
    }
    if (this.followUpTimer) {
      clearTimeout(this.followUpTimer)
    }
    this.followUpTimer = setTimeout(() => {
      this.followUpTimer = null
      void this.translatePending()
    }, 1200)
  }

  private async doTranslatePending(): Promise<void> {
    const config = await this.settings.getTranslationConfig()
    const batchSize = config.provider === 'openai' ? 4 : 2
    const initial = await this.store.get()
    const pending = initial.items
      .filter((item) => item.lang === 'en' && item.translation === 'pending')
      .sort((a, b) => b.publishedAt - a.publishedAt)

    if (pending.length === 0) {
      this.emitProgress({ phase: 'done', current: 0, total: 0, message: 'Все новости переведены' })
      return
    }

    let processed = 0
    this.emitProgress({
      phase: 'translating',
      current: 0,
      total: pending.length,
      message: `Перевожу новости: 0/${pending.length}`
    })

    for (let offset = 0; offset < pending.length; offset += batchSize) {
      const batch = pending.slice(offset, offset + batchSize)
      const translations = await Promise.allSettled(
        batch.map(async (item) => {
          const result = await this.translator.translateArticle({
            title: item.originalTitle,
            summary: item.originalSummary
          })
          return { item, result }
        })
      )

      const updates = new Map<
        string,
        { title: string; summary: string; translation: 'free' | 'ai' | 'error'; note?: string }
      >()
      translations.forEach((result, index) => {
        const item = batch[index]
        if (result.status === 'fulfilled') {
          updates.set(item.id, {
            title: result.value.result.title,
            summary: result.value.result.summary,
            translation: result.value.result.provider,
            note: result.value.result.note
          })
        } else {
          const message = result.reason instanceof Error ? result.reason.message : String(result.reason)
          updates.set(item.id, {
            title: item.originalTitle,
            summary: item.originalSummary,
            translation: 'error',
            note: message
          })
          log.warn(`[news] Не удалось перевести «${item.originalTitle}»: ${message}`)
        }
      })

      await this.store.update((state) => {
        for (const item of state.items) {
          const update = updates.get(item.id)
          if (!update) {
            continue
          }
          item.title = update.title
          item.summary = update.summary
          item.translation = update.translation
          item.translationNote = update.note
        }
      })

      processed += batch.length
      this.emit('news:updated')
      this.emitProgress({
        phase: 'translating',
        current: processed,
        total: pending.length,
        message: `Перевожу новости: ${Math.min(processed, pending.length)}/${pending.length}`
      })

      if (config.provider === 'free') {
        await new Promise((resolve) => setTimeout(resolve, 350))
      }
    }

    this.emitProgress({
      phase: 'done',
      current: pending.length,
      total: pending.length,
      message: 'Перевод новостей завершён'
    })
  }

  private emit(channel: string, payload?: unknown): void {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send(channel, payload)
      }
    }
  }

  private emitProgress(progress: NewsProgress): void {
    this.emit('news:progress', progress)
  }
}
