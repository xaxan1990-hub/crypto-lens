import { useMemo, useState } from 'react'
import { Plus, Search, SlidersHorizontal, Trash2 } from 'lucide-react'
import { INDICATORS, type IndicatorMeta } from '../chart/indicators'
import type { ActiveIndicator } from '../chart/types'
import { Modal } from './Modal'

interface IndicatorsModalProps {
  open: boolean
  active: ActiveIndicator[]
  onAdd: (indicator: IndicatorMeta) => void
  onRemove: (id: string) => void
  onUpdateParams: (id: string, params: number[]) => void
  onClose: () => void
}

function parseParams(value: string, indicatorName: string): number[] | null {
  const parts = value
    .split(',')
    .map((part) => part.trim().replace(',', '.'))
    .filter(Boolean)
  if (parts.length === 0) {
    return indicatorName === 'VOL' ? [] : null
  }
  const parsed = parts.map(Number)
  if (parsed.some((value) => !Number.isFinite(value) || value <= 0 || value > 5000)) {
    return null
  }
  return parsed
}

function ParamsInput({
  indicator,
  onCommit
}: {
  indicator: ActiveIndicator
  onCommit: (params: number[]) => void
}): React.JSX.Element {
  const [value, setValue] = useState(indicator.calcParams.join(', '))
  const [invalid, setInvalid] = useState(false)

  const commit = (): void => {
    const parsed = parseParams(value, indicator.name)
    if (!parsed) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    onCommit(parsed)
  }

  return (
    <input
      className={`params-input ${invalid ? 'invalid' : ''}`}
      value={value}
      placeholder={indicator.name === 'VOL' ? 'без MA' : ''}
      onChange={(event) => {
        setValue(event.target.value)
        setInvalid(false)
      }}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          commit()
          ;(event.target as HTMLInputElement).blur()
        }
      }}
      title="Периоды через запятую"
    />
  )
}

export function IndicatorsModal({
  open,
  active,
  onAdd,
  onRemove,
  onUpdateParams,
  onClose
}: IndicatorsModalProps): React.JSX.Element {
  const [search, setSearch] = useState('')
  const activeNames = new Set(active.map((indicator) => indicator.name))
  const query = search.trim().toLowerCase()

  const filtered = useMemo(
    () =>
      INDICATORS.filter((indicator) => {
        if (!query) {
          return true
        }
        return (
          indicator.name.toLowerCase().includes(query) ||
          indicator.label.toLowerCase().includes(query) ||
          indicator.description.toLowerCase().includes(query)
        )
      }),
    [query]
  )

  const overlayIndicators = filtered.filter((indicator) => indicator.pane === 'candle')
  const separateIndicators = filtered.filter((indicator) => indicator.pane === 'separate')

  return (
    <Modal
      open={open}
      title="Индикаторы"
      subtitle="Добавляй на график и настраивай периоды"
      onClose={onClose}
      size="large"
      className="indicators-modal"
    >
      <div className="indicators-layout">
        <section className="indicator-column">
          <div className="column-heading">
            <SlidersHorizontal size={15} />
            <span>Добавить</span>
          </div>
          <div className="search-field compact">
            <Search size={15} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Найти индикатор" />
          </div>
          <div className="indicator-add-list">
            {overlayIndicators.length > 0 ? (
              <>
                <div className="list-label">Поверх графика</div>
                {overlayIndicators.map((indicator) => (
                  <IndicatorAddRow
                    key={indicator.name}
                    indicator={indicator}
                    active={activeNames.has(indicator.name)}
                    onAdd={onAdd}
                  />
                ))}
              </>
            ) : null}
            {separateIndicators.length > 0 ? (
              <>
                <div className="list-label">В отдельной панели</div>
                {separateIndicators.map((indicator) => (
                  <IndicatorAddRow
                    key={indicator.name}
                    indicator={indicator}
                    active={activeNames.has(indicator.name)}
                    onAdd={onAdd}
                  />
                ))}
              </>
            ) : null}
            {filtered.length === 0 ? <div className="empty-state small">Индикатор не найден</div> : null}
          </div>
        </section>

        <section className="indicator-column active-column">
          <div className="column-heading">
            <span>На графике</span>
            <span className="count-badge">{active.length}</span>
          </div>
          {active.length === 0 ? (
            <div className="empty-state small">
              <p>Пока ничего не добавлено</p>
              <span>Выбери индикатор слева</span>
            </div>
          ) : (
            <div className="active-indicator-list">
              {active.map((indicator) => {
                const meta = INDICATORS.find((entry) => entry.name === indicator.name)
                return (
                  <div key={indicator.id} className="active-indicator-row">
                    <div className="active-indicator-info">
                      <strong>{indicator.name}</strong>
                      <span>{meta?.description ?? 'Индикатор'}</span>
                    </div>
                    <ParamsInput
                      key={`${indicator.id}-${indicator.calcParams.join('-')}`}
                      indicator={indicator}
                      onCommit={(params) => onUpdateParams(indicator.id, params)}
                    />
                    <button
                      className="icon-button danger"
                      onClick={() => onRemove(indicator.id)}
                      title="Удалить индикатор"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                )
              })}
            </div>
          )}
          <p className="hint-text">Периоды меняются через запятую. Изменения применяются сразу.</p>
        </section>
      </div>
    </Modal>
  )
}

function IndicatorAddRow({
  indicator,
  active,
  onAdd
}: {
  indicator: IndicatorMeta
  active: boolean
  onAdd: (indicator: IndicatorMeta) => void
}): React.JSX.Element {
  return (
    <button className="indicator-add-row" disabled={active} onClick={() => onAdd(indicator)}>
      <span className="indicator-abbr">{indicator.name}</span>
      <span className="indicator-description">{indicator.description}</span>
      <span className="indicator-add-icon">{active ? <span className="added-label">Добавлен</span> : <Plus size={15} />}</span>
    </button>
  )
}
