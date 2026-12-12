import { useEffect, useLayoutEffect, useState } from 'react'
import { AlertTriangle, Loader2, RefreshCw, RotateCw, X } from 'lucide-react'
import type { AppInfo, Settings, SettingsPatch, UpdateState, UsdtRubRate } from '@shared/types'
import { TitleBar, type AppTab } from './components/TitleBar'
import { ChartPage } from './pages/ChartPage'
import { NewsPage } from './pages/NewsPage'
import { PortfolioPage } from './pages/PortfolioPage'
import { SettingsModal, type SettingsTab } from './components/SettingsModal'
import { ToastProvider, useToast } from './components/Toast'
import { Logo } from './components/Logo'

export default function App(): React.JSX.Element {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  )
}

function AppShell(): React.JSX.Element {
  const { showToast } = useToast()
  const [settings, setSettings] = useState<Settings | null>(null)
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null)
  const [updateState, setUpdateState] = useState<UpdateState>({ status: 'idle' })
  const [tab, setTab] = useState<AppTab>('chart')
  const [unread, setUnread] = useState(0)
  const [rubRate, setRubRate] = useState<UsdtRubRate | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('translation')
  const [bootError, setBootError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const [loadedSettings, info, update, news] = await Promise.all([
          window.api.settings.get(),
          window.api.app.getInfo(),
          window.api.app.getUpdateState(),
          window.api.news.list({ pageSize: 10 })
        ])
        if (cancelled) {
          return
        }
        setSettings(loadedSettings)
        setAppInfo(info)
        setUpdateState(update)
        setUnread(news.unread)
      } catch (error) {
        if (!cancelled) {
          setBootError(error instanceof Error ? error.message : String(error))
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useLayoutEffect(() => {
    const theme = settings?.theme ?? 'dark'
    document.documentElement.dataset.theme = theme
    void window.api.app.setTheme(theme)
    // Принудительно перерисовываем панель заголовка: Chromium иногда
    // кеширует слой перетаскиваемого окна при смене темы.
    const titlebar = document.querySelector<HTMLElement>('.titlebar')
    if (titlebar) {
      const previousDisplay = titlebar.style.display
      titlebar.style.display = 'none'
      void titlebar.offsetHeight
      titlebar.style.display = previousDisplay
    }
  }, [settings?.theme])

  useEffect(() => {
    const unsubscribe = window.api.app.onUpdateState((state) => {
      setUpdateState(state)
    })
    return unsubscribe
  }, [])

  const refreshRubRate = async (): Promise<void> => {
    try {
      const rate = await window.api.rates.usdtRub(true)
      if (rate) {
        setRubRate(rate)
      }
    } catch {
      // Курс не критичен для работы графика и портфеля.
    }
  }

  useEffect(() => {
    let cancelled = false
    const load = (): void => {
      void window.api.rates
        .usdtRub()
        .then((rate) => {
          if (!cancelled && rate) {
            setRubRate(rate)
          }
        })
        .catch(() => {
          // ignore
        })
    }
    load()
    const timer = window.setInterval(load, 60_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    const refreshUnread = (): void => {
      void window.api.news
        .list({ pageSize: 5 })
        .then((result) => setUnread(result.unread))
        .catch(() => {
          // счётчик не критичен
        })
    }
    refreshUnread()
    const unsubscribe = window.api.news.onUpdated(refreshUnread)
    const timer = window.setInterval(refreshUnread, 5 * 60_000)
    return () => {
      unsubscribe()
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if (!event.ctrlKey && !event.metaKey) {
        return
      }
      if (event.key === '1') {
        event.preventDefault()
        setTab('chart')
      } else if (event.key === '2') {
        event.preventDefault()
        setTab('news')
      } else if (event.key === '3') {
        event.preventDefault()
        setTab('portfolio')
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const updateSettings = async (patch: SettingsPatch): Promise<Settings | null> => {
    try {
      const updated = await window.api.settings.update(patch)
      setSettings(updated)
      return updated
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'error')
      return null
    }
  }

  const openSettings = (target: SettingsTab = 'translation'): void => {
    setSettingsTab(target)
    setSettingsOpen(true)
  }

  const checkUpdates = async (): Promise<void> => {
    try {
      await window.api.app.checkForUpdates()
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'error')
    }
  }

  const installUpdate = (): void => {
    void window.api.app.installUpdate()
  }

  if (bootError) {
    return (
      <div className="boot-screen">
        <div className="boot-card">
          <AlertTriangle size={32} />
          <h1>Не удалось запустить CryptoLens</h1>
          <p>{bootError}</p>
          <button className="primary-button" onClick={() => window.location.reload()}>
            <RefreshCw size={15} /> Попробовать снова
          </button>
        </div>
      </div>
    )
  }

  if (!settings) {
    return (
      <div className="boot-screen">
        <Logo size={54} />
        <div className="boot-loading">
          <Loader2 size={18} className="spin" />
          <span>Запускаю CryptoLens…</span>
        </div>
      </div>
    )
  }

  return (
    <div className="app-shell" data-theme={settings.theme}>
      <TitleBar
        key={settings.theme}
        tab={tab}
        onTabChange={setTab}
        unread={unread}
        updateState={updateState}
        onOpenSettings={openSettings}
      />

      <main className="app-content">
        {tab === 'chart' ? (
          <ChartPage settings={settings} rubRate={rubRate} onUpdateSettings={updateSettings} />
        ) : tab === 'news' ? (
          <NewsPage />
        ) : (
          <PortfolioPage rubRate={rubRate} onRefreshRate={refreshRubRate} />
        )}
      </main>

      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        settings={settings}
        appInfo={appInfo}
        updateState={updateState}
        onClose={() => setSettingsOpen(false)}
        onSettingsUpdated={setSettings}
        onCheckUpdates={checkUpdates}
        onInstallUpdate={installUpdate}
      />

      <UpdateToast
        state={updateState}
        onOpenSettings={() => openSettings('updates')}
        onInstall={installUpdate}
      />
    </div>
  )
}

function UpdateToast({
  state,
  onOpenSettings,
  onInstall
}: {
  state: UpdateState
  onOpenSettings: () => void
  onInstall: () => void
}): React.JSX.Element | null {
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    setDismissed(false)
  }, [state.status, state.version])

  const visible =
    !dismissed &&
    (state.status === 'available' ||
      state.status === 'downloading' ||
      state.status === 'downloaded' ||
      (state.status === 'error' && state.manual))

  if (!visible) {
    return null
  }

  return (
    <div className="update-toast">
      <div className="update-toast-icon">
        {state.status === 'downloaded' ? <RotateCw size={20} /> : <RefreshCw size={20} className={state.status === 'downloading' ? 'spin' : ''} />}
      </div>
      <div className="update-toast-body">
        <strong>
          {state.status === 'downloaded'
            ? `Обновление v${state.version ?? ''} готово`
            : state.status === 'downloading'
              ? `Скачиваю обновление${state.version ? ` v${state.version}` : ''}`
              : state.status === 'error'
                ? 'Не удалось проверить обновление'
                : `Доступно обновление${state.version ? ` v${state.version}` : ''}`}
        </strong>
        {state.status === 'downloading' ? (
          <div className="progress-track slim">
            <div className="progress-fill" style={{ width: `${state.progress ?? 0}%` }} />
          </div>
        ) : (
          <p>
            {state.status === 'error'
              ? state.message
              : state.status === 'downloaded'
                ? 'Перезапусти приложение, чтобы применить изменения.'
                : 'Скачивается в фоне. Можно продолжать работу.'}
          </p>
        )}
        <div className="update-toast-actions">
          {state.status === 'downloaded' ? (
            <button className="primary-button small" onClick={onInstall}>
              Перезапустить
            </button>
          ) : (
            <button className="secondary-button small" onClick={onOpenSettings}>
              Подробнее
            </button>
          )}
        </div>
      </div>
      <button className="icon-button update-toast-close" onClick={() => setDismissed(true)} aria-label="Закрыть">
        <X size={15} />
      </button>
    </div>
  )
}
