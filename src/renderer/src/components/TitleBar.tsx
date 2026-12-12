import { Download, LineChart, Loader2, Newspaper, Settings2, Wallet } from 'lucide-react'
import type { UpdateState } from '@shared/types'
import { Logo } from './Logo'

export type AppTab = 'chart' | 'news' | 'portfolio'

interface TitleBarProps {
  tab: AppTab
  onTabChange: (tab: AppTab) => void
  unread: number
  updateState: UpdateState
  onOpenSettings: (tab?: 'translation' | 'news' | 'chart' | 'updates' | 'about') => void
}

export function TitleBar({ tab, onTabChange, unread, updateState, onOpenSettings }: TitleBarProps): React.JSX.Element {
  const updateLabel =
    updateState.status === 'downloaded'
      ? 'Перезапустить'
      : updateState.status === 'available' || updateState.status === 'downloading'
        ? `Обновление${updateState.version ? ` v${updateState.version}` : ''}`
        : null

  return (
    <header className="titlebar">
      <div className="brand no-drag" onClick={() => onTabChange('chart')} role="button" tabIndex={0}>
        <Logo size={26} />
        <span className="brand-name">CryptoLens</span>
      </div>

      <nav className="main-tabs no-drag">
        <button className={`main-tab ${tab === 'chart' ? 'active' : ''}`} onClick={() => onTabChange('chart')}>
          <LineChart size={16} />
          График
        </button>
        <button className={`main-tab ${tab === 'news' ? 'active' : ''}`} onClick={() => onTabChange('news')}>
          <Newspaper size={16} />
          Новости
          {unread > 0 ? <span className="tab-badge">{unread > 99 ? '99+' : unread}</span> : null}
        </button>
        <button
          className={`main-tab ${tab === 'portfolio' ? 'active' : ''}`}
          onClick={() => onTabChange('portfolio')}
        >
          <Wallet size={16} />
          Портфель
        </button>
      </nav>

      <div className="titlebar-spacer" />

      {updateLabel ? (
        <button className="update-pill no-drag" onClick={() => onOpenSettings('updates')} title="Открыть обновления">
          {updateState.status === 'downloading' ? <Loader2 size={14} className="spin" /> : <Download size={14} />}
          <span>{updateLabel}</span>
          {updateState.status === 'downloading' && updateState.progress ? (
            <span className="update-progress-mini">{updateState.progress}%</span>
          ) : null}
        </button>
      ) : null}

      <button className="icon-button titlebar-action no-drag" onClick={() => onOpenSettings()} title="Настройки">
        <Settings2 size={18} />
      </button>
    </header>
  )
}
