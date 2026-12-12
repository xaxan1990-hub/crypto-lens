import { useEffect, useState } from 'react'
import {
  BellRing,
  Bot,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  Info,
  KeyRound,
  Languages,
  LineChart,
  Loader2,
  Newspaper,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2
} from 'lucide-react'
import type { AppInfo, Settings, TranslationProviderType, TranslationTestResult, UpdateState } from '@shared/types'
import { useToast } from './Toast'
import { Modal } from './Modal'
import { Logo } from './Logo'

export type SettingsTab = 'translation' | 'news' | 'chart' | 'updates' | 'about'

interface SettingsModalProps {
  open: boolean
  initialTab: SettingsTab
  settings: Settings
  appInfo: AppInfo | null
  updateState: UpdateState
  onClose: () => void
  onSettingsUpdated: (settings: Settings) => void
  onCheckUpdates: () => Promise<void>
  onInstallUpdate: () => void
}

const PROVIDER_LABELS: Record<TranslationProviderType, string> = {
  free: 'Бесплатный',
  openai: 'Нейросеть (API)'
}

export function SettingsModal({
  open,
  initialTab,
  settings,
  appInfo,
  updateState,
  onClose,
  onSettingsUpdated,
  onCheckUpdates,
  onInstallUpdate
}: SettingsModalProps): React.JSX.Element | null {
  const { showToast } = useToast()
  const [tab, setTab] = useState<SettingsTab>(initialTab)
  const [provider, setProvider] = useState<TranslationProviderType>(settings.translationProvider)
  const [baseUrl, setBaseUrl] = useState(settings.translationBaseUrl)
  const [model, setModel] = useState(settings.translationModel)
  const [apiKey, setApiKey] = useState('')
  const [apiKeyTouched, setApiKeyTouched] = useState<string | null | undefined>(undefined)
  const [testing, setTesting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testResult, setTestResult] = useState<TranslationTestResult | null>(null)
  const [busyAction, setBusyAction] = useState<string | null>(null)

  useEffect(() => {
    if (!open) {
      return
    }
    setTab(initialTab)
    setProvider(settings.translationProvider)
    setBaseUrl(settings.translationBaseUrl)
    setModel(settings.translationModel)
    setApiKey('')
    setApiKeyTouched(undefined)
    setTestResult(null)
    // Намеренно синхронизируем форму только при открытии окна.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialTab])

  if (!open) {
    return null
  }

  const apply = async (patch: Parameters<typeof window.api.settings.update>[0]): Promise<Settings | null> => {
    try {
      const updated = await window.api.settings.update(patch)
      onSettingsUpdated(updated)
      return updated
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'error')
      return null
    }
  }

  const saveTranslation = async (): Promise<Settings | null> => {
    if (!/^https?:\/\//i.test(baseUrl.trim())) {
      showToast('Адрес API должен начинаться с http:// или https://', 'error')
      return null
    }
    if (!model.trim()) {
      showToast('Укажи модель', 'error')
      return null
    }
    setSaving(true)
    try {
      const patch: Parameters<typeof window.api.settings.update>[0] = {
        translationProvider: provider,
        translationBaseUrl: baseUrl.trim(),
        translationModel: model.trim()
      }
      if (apiKeyTouched !== undefined) {
        patch.apiKey = apiKeyTouched
      } else if (apiKey.trim()) {
        patch.apiKey = apiKey.trim()
      }
      const updated = await apply(patch)
      if (updated) {
        setApiKey('')
        setApiKeyTouched(undefined)
        showToast('Настройки перевода сохранены', 'success')
      }
      return updated
    } finally {
      setSaving(false)
    }
  }

  const testTranslation = async (): Promise<void> => {
    setTesting(true)
    setTestResult(null)
    try {
      const saved = await saveTranslation()
      if (!saved) {
        return
      }
      const result = await window.api.settings.testTranslation()
      setTestResult(result)
      if (result.ok) {
        showToast('Перевод работает', 'success')
      }
    } catch (error) {
      setTestResult({
        ok: false,
        provider,
        error: error instanceof Error ? error.message : String(error)
      })
    } finally {
      setTesting(false)
    }
  }

  const refreshNews = async (): Promise<void> => {
    setBusyAction('refresh')
    try {
      const result = await window.api.news.refresh()
      if (result.errors.length > 0) {
        showToast(`Новости обновлены, но ${result.errors.length} источников недоступны`, 'error', 6000)
      } else {
        showToast(result.added > 0 ? `Добавлено новостей: ${result.added}` : 'Новых новостей нет', 'success')
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'error')
    } finally {
      setBusyAction(null)
    }
  }

  const retranslate = async (): Promise<void> => {
    if (!window.confirm('Перевести заново все английские новости? Это может занять несколько минут.')) {
      return
    }
    setBusyAction('retranslate')
    try {
      await window.api.news.retranslateAll()
      showToast('Перевод запущен в фоне', 'success')
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'error')
    } finally {
      setBusyAction(null)
    }
  }

  const markAllRead = async (): Promise<void> => {
    setBusyAction('read')
    try {
      await window.api.news.markAllRead()
      showToast('Все новости отмечены прочитанными', 'success')
    } catch (error) {
      showToast(error instanceof Error ? error.message : String(error), 'error')
    } finally {
      setBusyAction(null)
    }
  }

  const setPreset = (preset: 'deepseek' | 'openrouter' | 'ollama'): void => {
    setProvider('openai')
    if (preset === 'deepseek') {
      setBaseUrl('https://api.deepseek.com/v1')
      setModel('deepseek-chat')
    } else if (preset === 'openrouter') {
      setBaseUrl('https://openrouter.ai/api/v1')
      setModel('')
    } else {
      setBaseUrl('http://127.0.0.1:11434/v1')
      setModel('qwen2.5:7b')
    }
    setTestResult(null)
  }

  const updateOne = async (patch: Parameters<typeof window.api.settings.update>[0]): Promise<void> => {
    await apply(patch)
  }

  const tabs: Array<{ id: SettingsTab; label: string; icon: React.JSX.Element }> = [
    { id: 'translation', label: 'Перевод', icon: <Languages size={16} /> },
    { id: 'news', label: 'Новости', icon: <Newspaper size={16} /> },
    { id: 'chart', label: 'График', icon: <LineChart size={16} /> },
    { id: 'updates', label: 'Обновления', icon: <RefreshCw size={16} /> },
    { id: 'about', label: 'О программе', icon: <Info size={16} /> }
  ]

  return (
    <Modal open={open} title="Настройки" subtitle="CryptoLens" onClose={onClose} size="large" className="settings-modal">
      <div className="settings-layout">
        <nav className="settings-nav">
          {tabs.map((entry) => (
            <button
              key={entry.id}
              className={`settings-nav-item ${tab === entry.id ? 'active' : ''}`}
              onClick={() => setTab(entry.id)}
            >
              {entry.icon}
              {entry.label}
            </button>
          ))}
          <div className="settings-nav-footer">
            <span>Версия {appInfo?.version ?? '…'}</span>
          </div>
        </nav>

        <div className="settings-content">
          {tab === 'translation' ? (
            <section>
              <div className="settings-heading">
                <h3>Перевод новостей</h3>
                <p>Бесплатный перевод доступен сразу. Подключи нейросеть, чтобы получать качественный перевод и краткую суть.</p>
              </div>

              <div className="segmented provider-segment">
                {(['free', 'openai'] as const).map((value) => (
                  <button
                    key={value}
                    className={provider === value ? 'active' : ''}
                    onClick={() => {
                      setProvider(value)
                      setTestResult(null)
                    }}
                  >
                    {PROVIDER_LABELS[value]}
                  </button>
                ))}
              </div>

              {provider === 'free' ? (
                <div className="settings-note">
                  <Wand2 size={17} />
                  <div>
                    <strong>Бесплатный машинный перевод</strong>
                    <p>Без ключей и регистрации. Переводит заголовки и описания, но качество ниже, возможны ошибки в терминах и лимиты сервиса.</p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="preset-row">
                    <span>Быстрый выбор:</span>
                    <button className="ghost-button" onClick={() => setPreset('deepseek')}>
                      DeepSeek
                    </button>
                    <button className="ghost-button" onClick={() => setPreset('openrouter')}>
                      OpenRouter
                    </button>
                    <button className="ghost-button" onClick={() => setPreset('ollama')}>
                      Ollama
                    </button>
                  </div>

                  <label className="field">
                    <span>Адрес API (OpenAI-совместимый)</span>
                    <input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://api.deepseek.com/v1" />
                  </label>
                  <label className="field">
                    <span>Модель</span>
                    <input value={model} onChange={(event) => setModel(event.target.value)} placeholder="deepseek-chat" />
                  </label>
                  <label className="field">
                    <span>API-ключ</span>
                    <div className="input-with-icon">
                      <KeyRound size={15} />
                      <input
                        type="password"
                        value={apiKey}
                        onChange={(event) => {
                          setApiKey(event.target.value)
                          setApiKeyTouched(event.target.value || undefined)
                        }}
                        placeholder={settings.apiKeyConfigured ? 'Ключ сохранён — оставь пустым, чтобы не менять' : 'Вставь ключ API'}
                        autoComplete="off"
                      />
                    </div>
                  </label>
                  <div className="key-actions">
                    <span className="secure-note">
                      <ShieldCheck size={14} />
                      Ключ хранится локально и шифруется средствами Windows.
                    </span>
                    {settings.apiKeyConfigured || apiKeyTouched ? (
                      <button
                        className="ghost-button danger"
                        onClick={() => {
                          setApiKey('')
                          setApiKeyTouched(null)
                          showToast('Ключ будет удалён после сохранения', 'info')
                        }}
                      >
                        <Trash2 size={14} /> Удалить ключ
                      </button>
                    ) : null}
                  </div>
                  <p className="hint-text">
                    Подходят DeepSeek, OpenRouter, локальный Ollama, LM Studio и другие сервисы с OpenAI-совместимым API. Для
                    Ollama ключ не нужен.
                  </p>
                </>
              )}

              <div className="button-row">
                <button className="primary-button" onClick={() => void saveTranslation()} disabled={saving || testing}>
                  {saving ? <Loader2 size={15} className="spin" /> : null}
                  Сохранить
                </button>
                <button className="secondary-button" onClick={() => void testTranslation()} disabled={testing || saving}>
                  {testing ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
                  Проверить перевод
                </button>
              </div>

              {testResult ? (
                <div className={`test-result ${testResult.ok ? 'ok' : 'error'}`}>
                  {testResult.ok ? <CheckCircle2 size={17} /> : <Bot size={17} />}
                  <div>
                    <strong>{testResult.ok ? 'Перевод работает' : 'Не удалось проверить перевод'}</strong>
                    {testResult.ok ? (
                      <p className="test-sample">{testResult.sample}</p>
                    ) : (
                      <p>{testResult.error}</p>
                    )}
                  </div>
                </div>
              ) : null}

              <div className="danger-zone">
                <div>
                  <strong>Перевести все новости заново</strong>
                  <p>Понадобится после смены провайдера или модели. Старые переводы будут заменены.</p>
                </div>
                <button className="secondary-button" onClick={() => void retranslate()} disabled={busyAction !== null}>
                  {busyAction === 'retranslate' ? <Loader2 size={15} className="spin" /> : <Languages size={15} />}
                  Переперевести
                </button>
              </div>
            </section>
          ) : null}

          {tab === 'news' ? (
            <section>
              <div className="settings-heading">
                <h3>Новости</h3>
                <p>Источники обновляются автоматически, пока приложение открыто.</p>
              </div>
              <label className="field">
                <span>Интервал обновления</span>
                <select
                  value={settings.newsIntervalMinutes}
                  onChange={(event) => void updateOne({ newsIntervalMinutes: Number(event.target.value) })}
                >
                  <option value={5}>Каждые 5 минут</option>
                  <option value={10}>Каждые 10 минут</option>
                  <option value={15}>Каждые 15 минут</option>
                  <option value={30}>Каждые 30 минут</option>
                  <option value={60}>Каждый час</option>
                </select>
              </label>

              <div className="settings-action-card">
                <div>
                  <strong>Обновить сейчас</strong>
                  <p>Загрузить свежие материалы со всех источников.</p>
                </div>
                <button className="secondary-button" onClick={() => void refreshNews()} disabled={busyAction !== null}>
                  {busyAction === 'refresh' ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
                  Обновить
                </button>
              </div>

              <div className="settings-action-card">
                <div>
                  <strong>Отметить всё прочитанным</strong>
                  <p>Убрать счётчик непрочитанных новостей.</p>
                </div>
                <button className="secondary-button" onClick={() => void markAllRead()} disabled={busyAction !== null}>
                  {busyAction === 'read' ? <Loader2 size={15} className="spin" /> : <CheckCircle2 size={15} />}
                  Отметить
                </button>
              </div>

              <div className="settings-note">
                <BellRing size={17} />
                <div>
                  <strong>Без уведомлений</strong>
                  <p>Программа не присылает системные уведомления. Новые новости видны на вкладке и в счётчике.</p>
                </div>
              </div>
            </section>
          ) : null}

          {tab === 'chart' ? (
            <section>
              <div className="settings-heading">
                <h3>График</h3>
                <p>Оформление и источник рыночных данных.</p>
              </div>

              <div className="field">
                <span>Тема</span>
                <div className="segmented">
                  <button
                    className={settings.theme === 'dark' ? 'active' : ''}
                    onClick={() => void updateOne({ theme: 'dark' })}
                  >
                    Тёмная
                  </button>
                  <button
                    className={settings.theme === 'light' ? 'active' : ''}
                    onClick={() => void updateOne({ theme: 'light' })}
                  >
                    Светлая
                  </button>
                </div>
              </div>

              <label className="field">
                <span>Источник данных</span>
                <select
                  value={settings.dataSource}
                  onChange={(event) =>
                    void updateOne({ dataSource: event.target.value as Settings['dataSource'] })
                  }
                >
                  <option value="auto">Автоматически (Bybit → Binance)</option>
                  <option value="bybit">Только Bybit</option>
                  <option value="binance">Только Binance</option>
                </select>
              </label>
              <p className="hint-text">При выборе «Автоматически» программа сама переключится на Binance, если Bybit недоступен.</p>

              <div className="settings-heading compact">
                <h3>Избранные пары</h3>
                <p>Добавляй пары через звёздочку в списке выбора.</p>
              </div>
              {settings.favoriteSymbols.length > 0 ? (
                <div className="favorite-settings-list">
                  {settings.favoriteSymbols.map((symbol) => (
                    <div key={symbol} className="favorite-settings-row">
                      <span>{symbol}</span>
                      <button
                        className="icon-button danger"
                        title="Убрать из избранного"
                        onClick={() =>
                          void updateOne({
                            favoriteSymbols: settings.favoriteSymbols.filter((entry) => entry !== symbol)
                          })
                        }
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="hint-text">Пока нет избранных пар.</p>
              )}
            </section>
          ) : null}

          {tab === 'updates' ? (
            <section>
              <div className="settings-heading">
                <h3>Обновления</h3>
                <p>Приложение проверяет новые версии при запуске и каждые 6 часов.</p>
              </div>

              <div className="version-card">
                <div>
                  <span className="version-label">Текущая версия</span>
                  <strong>{appInfo?.version ?? '…'}</strong>
                </div>
                <span className={`update-state state-${updateState.status}`}>{updateStatusText(updateState)}</span>
              </div>

              {updateState.status === 'downloading' && updateState.progress !== undefined ? (
                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${updateState.progress}%` }} />
                </div>
              ) : null}

              {updateState.message && (updateState.status === 'error' || updateState.status === 'not-available') ? (
                <p className={`update-message ${updateState.status === 'error' ? 'error-text' : ''}`}>{updateState.message}</p>
              ) : null}

              <div className="button-row">
                <button
                  className="primary-button"
                  onClick={() => void onCheckUpdates()}
                  disabled={updateState.status === 'checking' || updateState.status === 'downloading'}
                >
                  {updateState.status === 'checking' ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
                  Проверить обновления
                </button>
                {updateState.status === 'downloaded' ? (
                  <button className="primary-button install-button" onClick={onInstallUpdate}>
                    <RefreshCw size={15} />
                    Перезапустить и обновить
                  </button>
                ) : null}
              </div>

              <label className="switch-row">
                <div>
                  <strong>Автоматическая проверка</strong>
                  <p>Проверять и скачивать обновления без участия пользователя.</p>
                </div>
                <button
                  className={`switch ${settings.autoUpdate ? 'on' : ''}`}
                  onClick={() => void updateOne({ autoUpdate: !settings.autoUpdate })}
                  role="switch"
                  aria-checked={settings.autoUpdate}
                >
                  <span />
                </button>
              </label>

              <button
                className="link-button"
                onClick={() => void window.api.app.openExternal('https://github.com/xaxan1990-hub/crypto-lens/releases')}
              >
                <GitBranch size={15} /> Все версии на GitHub <ExternalLink size={13} />
              </button>
            </section>
          ) : null}

          {tab === 'about' ? (
            <section>
              <div className="about-hero">
                <Logo size={56} />
                <div>
                  <h3>CryptoLens</h3>
                  <p>Графики криптовалют и новости на русском</p>
                  <span>Версия {appInfo?.version ?? '…'}</span>
                </div>
              </div>
              <p className="about-text">
                Простая программа для анализа графиков: свечи, индикаторы, линии и Фибоначчи с ценой в рублях. Вторая
                вкладка собирает новости из ведущих криптоизданий и переводит их на русский язык. Третья — портфель покупок
                и продаж с расчётом прибыли в рублях.
              </p>
              <div className="settings-note">
                <Info size={17} />
                <div>
                  <strong>Не является инвестиционной рекомендацией</strong>
                  <p>Данные предоставляются публичными API бирж и могут задерживаться. Программа не совершает сделки.</p>
                </div>
              </div>
              <div className="about-links">
                <button
                  className="link-button"
                  onClick={() => void window.api.app.openExternal('https://github.com/xaxan1990-hub/crypto-lens')}
                >
                  <GitBranch size={15} /> Исходный код
                </button>
                <button
                  className="link-button"
                  onClick={() => void window.api.app.openExternal('https://klinecharts.com')}
                >
                  <ExternalLink size={15} /> Графики: KLineChart (Apache 2.0)
                </button>
                <button
                  className="link-button"
                  onClick={() => void window.api.app.openExternal('https://github.com/xaxan1990-hub/crypto-lens/releases')}
                >
                  <ExternalLink size={15} /> История обновлений
                </button>
              </div>
              <p className="copyright">© 2026 CryptoLens. Собрано для личного использования.</p>
            </section>
          ) : null}
        </div>
      </div>
    </Modal>
  )
}

function updateStatusText(state: UpdateState): string {
  switch (state.status) {
    case 'checking':
      return 'Проверяю…'
    case 'available':
      return `Доступна v${state.version ?? ''}`
    case 'downloading':
      return `Скачиваю${state.progress ? ` · ${state.progress}%` : '…'}`
    case 'downloaded':
      return 'Готово к установке'
    case 'not-available':
      return 'Актуальная версия'
    case 'error':
      return 'Ошибка проверки'
    default:
      return 'Готово'
  }
}
