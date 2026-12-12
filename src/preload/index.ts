import { contextBridge, ipcRenderer } from 'electron'
import type {
  CandleRequest,
  ChartSaveState,
  CryptoLensApi,
  NewsProgress,
  NewsQuery,
  SettingsPatch,
  SymbolQuery,
  UpdateState
} from '@shared/types'

const on = <T>(channel: string, callback: (payload: T) => void): (() => void) => {
  const listener = (_event: Electron.IpcRendererEvent, payload: T): void => {
    callback(payload)
  }
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const api: CryptoLensApi = {
  market: {
    getCandles: (request: CandleRequest) => ipcRenderer.invoke('market:candles', request),
    getSymbols: (query?: SymbolQuery) => ipcRenderer.invoke('market:symbols', query),
    getSymbolInfo: (symbol: string) => ipcRenderer.invoke('market:symbol-info', symbol),
    getPrices: (symbols: string[]) => ipcRenderer.invoke('market:prices', symbols),
    getChartState: (key: string) => ipcRenderer.invoke('chart:get-state', key),
    saveChartState: (key: string, state: ChartSaveState) => ipcRenderer.invoke('chart:save-state', key, state)
  },
  rates: {
    usdtRub: (force?: boolean) => ipcRenderer.invoke('rates:usdt-rub', force)
  },
  portfolio: {
    list: () => ipcRenderer.invoke('portfolio:list'),
    add: (input) => ipcRenderer.invoke('portfolio:add', input),
    remove: (id: string) => ipcRenderer.invoke('portfolio:remove', id),
    clear: () => ipcRenderer.invoke('portfolio:clear')
  },
  news: {
    list: (query?: NewsQuery) => ipcRenderer.invoke('news:list', query),
    refresh: () => ipcRenderer.invoke('news:refresh'),
    markRead: (id: string, read: boolean) => ipcRenderer.invoke('news:mark-read', id, read),
    markAllRead: () => ipcRenderer.invoke('news:mark-all-read'),
    retranslateAll: () => ipcRenderer.invoke('news:retranslate-all'),
    openExternal: (url: string) => ipcRenderer.invoke('app:open-external', url),
    onUpdated: (callback: () => void) => on<void>('news:updated', callback),
    onProgress: (callback: (progress: NewsProgress) => void) => on<NewsProgress>('news:progress', callback)
  },
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    update: (patch: SettingsPatch) => ipcRenderer.invoke('settings:update', patch),
    testTranslation: () => ipcRenderer.invoke('settings:test-translation')
  },
  app: {
    getInfo: () => ipcRenderer.invoke('app:get-info'),
    getUpdateState: () => ipcRenderer.invoke('app:get-update-state'),
    setTheme: (theme) => ipcRenderer.invoke('app:set-theme', theme),
    checkForUpdates: () => ipcRenderer.invoke('app:check-updates'),
    installUpdate: () => ipcRenderer.invoke('app:install-update'),
    openExternal: (url: string) => ipcRenderer.invoke('app:open-external', url),
    saveScreenshot: (dataUrl: string, suggestedName: string) =>
      ipcRenderer.invoke('app:save-screenshot', dataUrl, suggestedName),
    onUpdateState: (callback: (state: UpdateState) => void) => on<UpdateState>('app:update-state', callback)
  }
}

contextBridge.exposeInMainWorld('api', api)
