import { app } from 'electron'
import { join } from 'node:path'
import { JsonStore } from './json-store'

interface CacheEntry {
  v: string
  at: number
}

interface CacheData {
  entries: Record<string, CacheEntry>
}

const MAX_ENTRIES = 5000

export class TranslationCache {
  private readonly store = new JsonStore<CacheData>(
    join(app.getPath('userData'), 'translation-cache.json'),
    () => ({ entries: {} })
  )
  private data: CacheData | null = null
  private persistTimer: NodeJS.Timeout | null = null

  private async load(): Promise<CacheData> {
    if (this.data === null) {
      this.data = await this.store.get()
    }
    return this.data
  }

  async get(key: string): Promise<string | null> {
    const data = await this.load()
    return data.entries[key]?.v ?? null
  }

  async set(key: string, value: string): Promise<void> {
    const data = await this.load()
    data.entries[key] = { v: value, at: Date.now() }
    const keys = Object.keys(data.entries)
    if (keys.length > MAX_ENTRIES) {
      keys
        .sort((a, b) => (data.entries[a]?.at ?? 0) - (data.entries[b]?.at ?? 0))
        .slice(0, keys.length - MAX_ENTRIES)
        .forEach((oldKey) => delete data.entries[oldKey])
    }
    this.schedulePersist()
  }

  async flush(): Promise<void> {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer)
      this.persistTimer = null
    }
    if (this.data) {
      await this.store.set(this.data)
    }
  }

  private schedulePersist(): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer)
    }
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null
      if (this.data) {
        void this.store.set(this.data).catch(() => {
          // Ошибка записи кэша не должна ломать перевод.
        })
      }
    }, 1500)
  }
}
