export const INTERVALS = ['1m', '5m', '15m', '1h', '4h', '1d', '1w'] as const

export type Interval = (typeof INTERVALS)[number]

export const INTERVAL_LABELS: Record<Interval, string> = {
  '1m': '1м',
  '5m': '5м',
  '15m': '15м',
  '1h': '1ч',
  '4h': '4ч',
  '1d': '1д',
  '1w': '1н'
}

export const INTERVAL_MS: Record<Interval, number> = {
  '1m': 60_000,
  '5m': 300_000,
  '15m': 900_000,
  '1h': 3_600_000,
  '4h': 14_400_000,
  '1d': 86_400_000,
  '1w': 604_800_000
}

export type MarketSource = 'bybit' | 'binance'
export type DataSourcePreference = 'auto' | MarketSource

export interface Candle {
  timestamp: number
  open: number
  high: number
  low: number
  close: number
  volume: number
  turnover?: number
}

export interface CandleRequest {
  symbol: string
  interval: Interval
  before?: number
  limit?: number
}

export interface SymbolInfo {
  symbol: string
  baseAsset: string
  quoteAsset: string
  pricePrecision: number
  volumePrecision: number
  lastPrice: number
  change24h: number
  volume24h: number
  source: MarketSource
}

export interface SymbolQuery {
  search?: string
  limit?: number
}

export interface UsdtRubRate {
  rate: number
  source: string
  updatedAt: number
  stale?: boolean
}

export type PortfolioSide = 'buy' | 'sell'

export interface PortfolioTransaction {
  id: string
  symbol: string
  side: PortfolioSide
  amount: number
  rubAmount: number
  date: number
  note?: string
  createdAt: number
}

export interface PortfolioAddInput {
  symbol: string
  side: PortfolioSide
  amount: number
  rubAmount: number
  date: number
  note?: string
}

export type TranslationKind = 'none' | 'pending' | 'free' | 'ai' | 'error'

export interface NewsItem {
  id: string
  sourceId: string
  sourceName: string
  sourceColor: string
  lang: 'en' | 'ru'
  originalTitle: string
  title: string
  originalSummary: string
  summary: string
  url: string
  imageUrl?: string
  publishedAt: number
  fetchedAt: number
  read: boolean
  translation: TranslationKind
  translationNote?: string
}

export interface NewsSourceStat {
  id: string
  name: string
  color: string
  count: number
}

export interface NewsQuery {
  page?: number
  pageSize?: number
  sourceId?: string
  search?: string
  unreadOnly?: boolean
}

export interface NewsListResult {
  items: NewsItem[]
  total: number
  sources: NewsSourceStat[]
  lastUpdated: number | null
  refreshing: boolean
  unread: number
}

export interface NewsRefreshResult {
  added: number
  total: number
  errors: Array<{ source: string; message: string }>
  lastUpdated: number
}

export type TranslationProviderType = 'free' | 'openai'

export type ThemeName = 'dark' | 'light'

export interface Settings {
  translationProvider: TranslationProviderType
  translationBaseUrl: string
  translationModel: string
  apiKeyConfigured: boolean
  newsIntervalMinutes: number
  theme: ThemeName
  dataSource: DataSourcePreference
  autoUpdate: boolean
  favoriteSymbols: string[]
  defaultSymbol: string
  defaultInterval: Interval
}

export interface SettingsPatch {
  translationProvider?: TranslationProviderType
  translationBaseUrl?: string
  translationModel?: string
  apiKey?: string | null
  newsIntervalMinutes?: number
  theme?: ThemeName
  dataSource?: DataSourcePreference
  autoUpdate?: boolean
  favoriteSymbols?: string[]
  defaultSymbol?: string
  defaultInterval?: Interval
}

export interface TranslationTestResult {
  ok: boolean
  provider: TranslationProviderType
  sample?: string
  error?: string
}

export interface SavedOverlayPoint {
  timestamp?: number
  value?: number
}

export interface SavedOverlay {
  name: string
  points: SavedOverlayPoint[]
  styles?: unknown
  extendData?: unknown
  visible?: boolean
  lock?: boolean
  zLevel?: number
}

export interface SavedIndicator {
  name: string
  calcParams?: number[]
  pane: 'candle' | 'separate'
  visible?: boolean
}

export interface ChartSaveState {
  overlays: SavedOverlay[]
  indicators: SavedIndicator[]
}

export type UpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'not-available'
  | 'error'

export interface UpdateState {
  status: UpdateStatus
  version?: string
  progress?: number
  message?: string
  manual?: boolean
}

export interface AppInfo {
  version: string
  isPackaged: boolean
  platform: string
}

export interface NewsProgress {
  phase: 'fetching' | 'translating' | 'done'
  current: number
  total: number
  message: string
}

export interface CryptoLensApi {
  market: {
    getCandles(request: CandleRequest): Promise<Candle[]>
    getSymbols(query?: SymbolQuery): Promise<SymbolInfo[]>
    getSymbolInfo(symbol: string): Promise<SymbolInfo>
    getPrices(symbols: string[]): Promise<Record<string, SymbolInfo>>
    getChartState(key: string): Promise<ChartSaveState | null>
    saveChartState(key: string, state: ChartSaveState): Promise<void>
  }
  rates: {
    usdtRub(force?: boolean): Promise<UsdtRubRate | null>
  }
  portfolio: {
    list(): Promise<PortfolioTransaction[]>
    add(input: PortfolioAddInput): Promise<PortfolioTransaction[]>
    remove(id: string): Promise<PortfolioTransaction[]>
    clear(): Promise<void>
  }
  news: {
    list(query?: NewsQuery): Promise<NewsListResult>
    refresh(): Promise<NewsRefreshResult>
    markRead(id: string, read: boolean): Promise<void>
    markAllRead(): Promise<void>
    retranslateAll(): Promise<void>
    openExternal(url: string): Promise<void>
    onUpdated(callback: () => void): () => void
    onProgress(callback: (progress: NewsProgress) => void): () => void
  }
  settings: {
    get(): Promise<Settings>
    update(patch: SettingsPatch): Promise<Settings>
    testTranslation(): Promise<TranslationTestResult>
  }
  app: {
    getInfo(): Promise<AppInfo>
    getUpdateState(): Promise<UpdateState>
    setTheme(theme: ThemeName): Promise<void>
    checkForUpdates(): Promise<void>
    installUpdate(): Promise<void>
    openExternal(url: string): Promise<void>
    saveScreenshot(dataUrl: string, suggestedName: string): Promise<string | null>
    onUpdateState(callback: (state: UpdateState) => void): () => void
  }
}
