import { app, BrowserWindow, dialog, ipcMain, Menu, shell } from 'electron'
import { join } from 'node:path'
import { promises as fs } from 'node:fs'
import log from 'electron-log/main'
import type {
  CandleRequest,
  ChartSaveState,
  NewsQuery,
  PortfolioAddInput,
  SettingsPatch,
  SymbolQuery,
  ThemeName
} from '@shared/types'
import { MarketService } from './services/market'
import { ChartStateStore } from './services/chart-store'
import { NewsService } from './services/news'
import { PortfolioService } from './services/portfolio'
import { RatesService } from './services/rates'
import { SettingsService } from './services/settings'
import { TranslationCache } from './services/translation-cache'
import { TranslationService } from './services/translate'
import { UpdateManager } from './updater'

log.initialize()
log.transports.file.level = 'info'
// В установленной версии не пишем в консоль: если приложение запущено
// без терминала, запись в stdout приводит к EPIPE и рекурсивным ошибкам.
log.transports.console.level = app.isPackaged ? false : 'info'

function safeLogError(message: string, error: unknown): void {
  try {
    if (error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'EPIPE') {
      return
    }
    log.error(message, error)
  } catch {
    // Логирование не должно ронять приложение.
  }
}

let mainWindow: BrowserWindow | null = null
let newsService: NewsService | null = null
let updater: UpdateManager | null = null
let translationCache: TranslationCache | null = null
let currentTheme: ThemeName = 'dark'

process.on('uncaughtException', (error) => {
  safeLogError('[main] Необработанная ошибка:', error)
})
process.on('unhandledRejection', (reason) => {
  safeLogError('[main] Необработанный reject:', reason)
})

function iconPath(): string {
  return app.isPackaged ? join(process.resourcesPath, 'icon.png') : join(app.getAppPath(), 'build/icon.png')
}

function titlebarColors(theme: ThemeName): { color: string; symbolColor: string; background: string } {
  return theme === 'light'
    ? { color: '#f3f5f9', symbolColor: '#3b4a5e', background: '#f3f5f9' }
    : { color: '#080b10', symbolColor: '#c9d2e3', background: '#080b10' }
}

function applyTitlebarTheme(window: BrowserWindow, theme: ThemeName): void {
  const colors = titlebarColors(theme)
  try {
    window.setTitleBarOverlay({ color: colors.color, symbolColor: colors.symbolColor, height: 40 })
    window.setBackgroundColor(colors.background)
  } catch {
    // В некоторых окружениях overlay недоступен — это не критично.
  }
}

function createWindow(): BrowserWindow {
  const colors = titlebarColors(currentTheme)
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1040,
    minHeight: 680,
    show: false,
    backgroundColor: colors.background,
    title: 'CryptoLens',
    icon: iconPath(),
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: colors.color,
      symbolColor: colors.symbolColor,
      height: 40
    },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  })

  window.once('ready-to-show', () => {
    window.show()
  })

  window.on('focus', () => {
    void updater?.check(false)
  })

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  window.webContents.on('will-navigate', (event, url) => {
    const currentUrl = window.webContents.getURL()
    if (url !== currentUrl) {
      event.preventDefault()
      if (/^https?:\/\//i.test(url)) {
        void shell.openExternal(url)
      }
    }
  })

  if (!app.isPackaged) {
    window.webContents.on('before-input-event', (_event, input) => {
      if (input.control && input.shift && input.key.toLowerCase() === 'i') {
        window.webContents.toggleDevTools()
      }
      if (input.key === 'F12') {
        window.webContents.toggleDevTools()
      }
    })
  }

  if (process.env['ELECTRON_RENDERER_URL']) {
    void window.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void window.loadFile(join(__dirname, '../renderer/index.html'))
  }

  window.on('closed', () => {
    if (mainWindow === window) {
      mainWindow = null
    }
  })

  return window
}

function registerIpc(
  settings: SettingsService,
  market: MarketService,
  chartStore: ChartStateStore,
  news: NewsService,
  translator: TranslationService,
  rates: RatesService,
  portfolio: PortfolioService
): void {
  ipcMain.handle('market:candles', (_event, request: CandleRequest) => market.getCandles(request))
  ipcMain.handle('market:symbols', (_event, query: SymbolQuery) => market.getSymbols(query))
  ipcMain.handle('market:symbol-info', (_event, symbol: string) => market.getSymbolInfo(symbol))
  ipcMain.handle('market:prices', (_event, symbols: string[]) => market.getPrices(symbols))

  ipcMain.handle('rates:usdt-rub', (_event, force?: boolean) => rates.getUsdtRub(Boolean(force)))

  ipcMain.handle('portfolio:list', () => portfolio.list())
  ipcMain.handle('portfolio:add', (_event, input: PortfolioAddInput) => portfolio.add(input))
  ipcMain.handle('portfolio:remove', (_event, id: string) => portfolio.remove(id))
  ipcMain.handle('portfolio:clear', () => portfolio.clear())

  ipcMain.handle('chart:get-state', (_event, key: string) => chartStore.get(key))
  ipcMain.handle('chart:save-state', (_event, key: string, state: ChartSaveState) => chartStore.save(key, state))

  ipcMain.handle('news:list', (_event, query: NewsQuery) => news.list(query))
  ipcMain.handle('news:refresh', () => news.refresh())
  ipcMain.handle('news:mark-read', (_event, id: string, read: boolean) => news.markRead(id, read))
  ipcMain.handle('news:mark-all-read', () => news.markAllRead())
  ipcMain.handle('news:retranslate-all', () => news.retranslateAll())

  ipcMain.handle('settings:get', () => settings.getPublic())
  ipcMain.handle('settings:update', async (_event, patch: SettingsPatch) => {
    const updated = await settings.update(patch)
    await news.restartSchedule()
    return updated
  })
  ipcMain.handle('settings:test-translation', () => translator.testTranslation())

  ipcMain.handle('app:get-info', () => ({
    version: app.getVersion(),
    isPackaged: app.isPackaged,
    platform: process.platform
  }))
  ipcMain.handle('app:get-update-state', () => updater?.getState() ?? { status: 'idle' })
  ipcMain.handle('app:set-theme', (event, theme: ThemeName) => {
    currentTheme = theme === 'light' ? 'light' : 'dark'
    const window = BrowserWindow.fromWebContents(event.sender)
    if (window) {
      applyTitlebarTheme(window, currentTheme)
    }
  })
  ipcMain.handle('app:check-updates', () => updater?.check(true))
  ipcMain.handle('app:install-update', () => updater?.install())
  ipcMain.handle('app:open-external', (_event, url: string) => {
    if (/^https?:\/\//i.test(url)) {
      return shell.openExternal(url)
    }
    return Promise.resolve()
  })
  ipcMain.handle('app:save-screenshot', async (event, dataUrl: string, suggestedName: string) => {
    if (!/^data:image\/png;base64,[a-z0-9+/=]+$/i.test(dataUrl)) {
      throw new Error('Некорректный формат изображения')
    }
    const window = BrowserWindow.fromWebContents(event.sender)
    const safeName = (suggestedName || 'cryptolens-chart').replace(/[^\p{L}\p{N}_.-]+/gu, '-').slice(0, 80)
    const options = {
      title: 'Сохранить снимок графика',
      defaultPath: `${safeName}.png`,
      filters: [{ name: 'PNG', extensions: ['png'] }]
    }
    const result = window ? await dialog.showSaveDialog(window, options) : await dialog.showSaveDialog(options)
    if (result.canceled || !result.filePath) {
      return null
    }
    const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1)
    await fs.writeFile(result.filePath, Buffer.from(base64, 'base64'))
    return result.filePath
  })
}

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore()
      }
      mainWindow.focus()
    }
  })

  app.whenReady().then(async () => {
    app.setAppUserModelId('com.xaxan1990.cryptolens')
    Menu.setApplicationMenu(null)
    const settings = new SettingsService()
    currentTheme = (await settings.getStored()).theme
    translationCache = new TranslationCache()
    const translator = new TranslationService(settings, translationCache)
    const market = new MarketService(settings)
    const chartStore = new ChartStateStore()
    const rates = new RatesService()
    const portfolio = new PortfolioService()
    newsService = new NewsService(settings, translator)
    updater = new UpdateManager(settings)

    registerIpc(settings, market, chartStore, newsService, translator, rates, portfolio)
    updater.init()
    mainWindow = createWindow()
    void newsService.start()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        mainWindow = createWindow()
      }
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit()
    }
  })

  app.on('before-quit', () => {
    updater?.dispose()
    newsService?.stop()
    if (translationCache) {
      void translationCache.flush()
    }
  })
}
