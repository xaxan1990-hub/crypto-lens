import { app, safeStorage } from 'electron'
import { join } from 'node:path'
import log from 'electron-log/main'
import { INTERVALS, type Interval, type Settings, type SettingsPatch, type TranslationProviderType } from '@shared/types'
import { JsonStore } from './json-store'

interface StoredSettings extends Omit<Settings, 'apiKeyConfigured'> {
  encryptedApiKey: string
}

const DEFAULT_SETTINGS: StoredSettings = {
  translationProvider: 'free',
  translationBaseUrl: 'https://api.deepseek.com/v1',
  translationModel: 'deepseek-chat',
  encryptedApiKey: '',
  newsIntervalMinutes: 10,
  theme: 'dark',
  dataSource: 'auto',
  autoUpdate: true,
  favoriteSymbols: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'XRPUSDT', 'BNBUSDT'],
  defaultSymbol: 'BTCUSDT',
  defaultInterval: '1h'
}

const SYMBOL_RE = /^[A-Z0-9]{2,30}$/

export class SettingsService {
  private readonly store = new JsonStore<StoredSettings>(
    join(app.getPath('userData'), 'settings.json'),
    () => ({ ...DEFAULT_SETTINGS, favoriteSymbols: [...DEFAULT_SETTINGS.favoriteSymbols] })
  )

  async getStored(): Promise<StoredSettings> {
    const stored = await this.store.get()
    return this.normalize(stored)
  }

  async getPublic(): Promise<Settings> {
    const stored = await this.getStored()
    return this.toPublic(stored)
  }

  async update(patch: SettingsPatch): Promise<Settings> {
    const next = await this.store.update((stored) => {
      const draft: StoredSettings = { ...stored }

      if (patch.translationProvider === 'free' || patch.translationProvider === 'openai') {
        draft.translationProvider = patch.translationProvider
      }
      if (typeof patch.translationBaseUrl === 'string') {
        const value = patch.translationBaseUrl.trim()
        if (value.length === 0 || /^https?:\/\//i.test(value)) {
          draft.translationBaseUrl = value
        }
      }
      if (typeof patch.translationModel === 'string') {
        draft.translationModel = patch.translationModel.trim().slice(0, 120)
      }
      if (patch.apiKey !== undefined) {
        const apiKey = patch.apiKey?.trim() ?? ''
        draft.encryptedApiKey = apiKey ? this.encryptSecret(apiKey) : ''
      }
      if (typeof patch.newsIntervalMinutes === 'number' && Number.isFinite(patch.newsIntervalMinutes)) {
        draft.newsIntervalMinutes = Math.min(120, Math.max(5, Math.round(patch.newsIntervalMinutes)))
      }
      if (patch.theme === 'dark' || patch.theme === 'light') {
        draft.theme = patch.theme
      }
      if (patch.dataSource === 'auto' || patch.dataSource === 'bybit' || patch.dataSource === 'binance') {
        draft.dataSource = patch.dataSource
      }
      if (typeof patch.autoUpdate === 'boolean') {
        draft.autoUpdate = patch.autoUpdate
      }
      if (Array.isArray(patch.favoriteSymbols)) {
        const unique = new Set<string>()
        for (const raw of patch.favoriteSymbols) {
          const symbol = String(raw).trim().toUpperCase()
          if (SYMBOL_RE.test(symbol)) {
            unique.add(symbol)
          }
        }
        draft.favoriteSymbols = [...unique].slice(0, 30)
      }
      if (typeof patch.defaultSymbol === 'string') {
        const symbol = patch.defaultSymbol.trim().toUpperCase()
        if (SYMBOL_RE.test(symbol)) {
          draft.defaultSymbol = symbol
        }
      }
      if (patch.defaultInterval && (INTERVALS as readonly string[]).includes(patch.defaultInterval)) {
        draft.defaultInterval = patch.defaultInterval as Interval
      }

      return this.normalize(draft)
    })
    return this.toPublic(next)
  }

  async getApiKey(): Promise<string | null> {
    const stored = await this.getStored()
    return this.decryptSecret(stored.encryptedApiKey)
  }

  async getTranslationConfig(): Promise<{
    provider: TranslationProviderType
    baseUrl: string
    model: string
    apiKey: string | null
  }> {
    const stored = await this.getStored()
    return {
      provider: stored.translationProvider,
      baseUrl: stored.translationBaseUrl,
      model: stored.translationModel,
      apiKey: this.decryptSecret(stored.encryptedApiKey)
    }
  }

  private normalize(input: StoredSettings): StoredSettings {
    const merged: StoredSettings = { ...DEFAULT_SETTINGS, ...input }
    if (merged.translationProvider !== 'openai') {
      merged.translationProvider = 'free'
    }
    if (!/^https?:\/\//i.test(merged.translationBaseUrl)) {
      merged.translationBaseUrl = DEFAULT_SETTINGS.translationBaseUrl
    }
    merged.newsIntervalMinutes = Math.min(120, Math.max(5, Math.round(merged.newsIntervalMinutes || 10)))
    if (merged.theme !== 'light') {
      merged.theme = 'dark'
    }
    if (merged.dataSource !== 'bybit' && merged.dataSource !== 'binance') {
      merged.dataSource = 'auto'
    }
    merged.autoUpdate = merged.autoUpdate !== false
    merged.favoriteSymbols = Array.isArray(merged.favoriteSymbols)
      ? [...new Set(merged.favoriteSymbols.map((s) => String(s).toUpperCase()).filter((s) => SYMBOL_RE.test(s)))].slice(0, 30)
      : [...DEFAULT_SETTINGS.favoriteSymbols]
    if (!SYMBOL_RE.test(merged.defaultSymbol)) {
      merged.defaultSymbol = DEFAULT_SETTINGS.defaultSymbol
    }
    if (!(INTERVALS as readonly string[]).includes(merged.defaultInterval)) {
      merged.defaultInterval = DEFAULT_SETTINGS.defaultInterval
    }
    return merged
  }

  private toPublic(stored: StoredSettings): Settings {
    const { encryptedApiKey, ...rest } = stored
    return { ...rest, apiKeyConfigured: Boolean(encryptedApiKey) }
  }

  private encryptSecret(value: string): string {
    try {
      if (safeStorage.isEncryptionAvailable()) {
        return `enc:${safeStorage.encryptString(value).toString('base64')}`
      }
    } catch (error) {
      log.warn('[settings] safeStorage недоступен', error)
    }
    return `plain:${Buffer.from(value, 'utf8').toString('base64')}`
  }

  private decryptSecret(value: string): string | null {
    if (!value) {
      return null
    }
    try {
      if (value.startsWith('enc:')) {
        return safeStorage.decryptString(Buffer.from(value.slice(4), 'base64'))
      }
      if (value.startsWith('plain:')) {
        return Buffer.from(value.slice(6), 'base64').toString('utf8')
      }
    } catch (error) {
      log.warn('[settings] Не удалось расшифровать API-ключ', error)
    }
    return null
  }
}
