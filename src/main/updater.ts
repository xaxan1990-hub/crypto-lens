import { app, BrowserWindow } from 'electron'
import { autoUpdater } from 'electron-updater'
import log from 'electron-log/main'
import type { UpdateState } from '@shared/types'
import type { SettingsService } from './services/settings'

const CHECK_INTERVAL = 6 * 60 * 60_000

export class UpdateManager {
  private state: UpdateState = { status: 'idle' }
  private timer: NodeJS.Timeout | null = null
  private startupTimer: NodeJS.Timeout | null = null
  private checking = false
  private manual = false
  private lastAutoCheck = 0

  constructor(private readonly settings: SettingsService) {}

  init(): void {
    autoUpdater.logger = log
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.allowPrerelease = false
    autoUpdater.disableWebInstaller = true

    autoUpdater.on('checking-for-update', () => {
      this.set({ status: 'checking', manual: this.manual })
    })
    autoUpdater.on('update-available', (info) => {
      this.set({ status: 'available', version: info.version, manual: this.manual })
    })
    autoUpdater.on('update-not-available', (info) => {
      this.set({
        status: 'not-available',
        version: info.version,
        manual: this.manual,
        message: 'Установлена последняя версия'
      })
    })
    autoUpdater.on('error', (error) => {
      log.warn('[updater] Ошибка обновления:', error)
      this.set({
        status: 'error',
        manual: this.manual,
        message: error instanceof Error ? error.message : String(error)
      })
    })
    autoUpdater.on('download-progress', (progress) => {
      this.set({
        status: 'downloading',
        progress: Math.round(progress.percent),
        manual: this.manual
      })
    })
    autoUpdater.on('update-downloaded', (info) => {
      this.set({ status: 'downloaded', version: info.version, manual: this.manual })
    })

    this.startupTimer = setTimeout(() => {
      void this.check(false)
    }, 15_000)

    this.timer = setInterval(() => {
      void this.check(false)
    }, CHECK_INTERVAL)
  }

  getState(): UpdateState {
    return this.state
  }

  async check(manual: boolean): Promise<void> {
    this.manual = manual
    if (!app.isPackaged) {
      this.set({
        status: 'not-available',
        manual,
        message: 'Проверка обновлений доступна в установленной версии'
      })
      return
    }
    if (this.checking) {
      return
    }
    const stored = await this.settings.getStored()
    if (!manual && !stored.autoUpdate) {
      return
    }
    if (!manual && Date.now() - this.lastAutoCheck < 60 * 60_000) {
      return
    }
    if (!manual) {
      this.lastAutoCheck = Date.now()
    }
    this.checking = true
    try {
      await autoUpdater.checkForUpdates()
    } catch (error) {
      log.warn('[updater] Не удалось проверить обновления:', error)
      this.set({
        status: 'error',
        manual,
        message: error instanceof Error ? error.message : String(error)
      })
    } finally {
      this.checking = false
    }
  }

  install(): void {
    if (this.state.status === 'downloaded') {
      // Тихая установка и автоматический запуск новой версии.
      autoUpdater.quitAndInstall(true, true)
    }
  }

  dispose(): void {
    if (this.timer) {
      clearInterval(this.timer)
      this.timer = null
    }
    if (this.startupTimer) {
      clearTimeout(this.startupTimer)
      this.startupTimer = null
    }
  }

  private set(state: UpdateState): void {
    this.state = state
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed()) {
        window.webContents.send('app:update-state', state)
      }
    }
  }
}
