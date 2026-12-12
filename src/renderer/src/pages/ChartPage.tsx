import { useEffect, useRef, useState } from 'react'
import { dispose, init, type KLineData, type Period } from 'klinecharts'
import {
  AlignJustify,
  Camera,
  ChevronDown,
  Loader2,
  Minus,
  MousePointer2,
  MoveUpRight,
  Pencil,
  Redo2,
  RefreshCw,
  Ruler,
  SlidersHorizontal,
  Square,
  Star,
  StarOff,
  Trash2,
  TrendingUp,
  Type,
  Undo2
} from 'lucide-react'
import {
  INTERVAL_LABELS,
  type ChartSaveState,
  type Interval,
  type SavedIndicator,
  type SavedOverlay,
  type Settings,
  type SettingsPatch,
  type SymbolInfo,
  type UsdtRubRate
} from '@shared/types'
import { getChartStyles } from '../chart/styles'
import { INDICATOR_MAP, type IndicatorMeta } from '../chart/indicators'
import { registerCustomChartParts } from '../chart/register'
import type { ActiveIndicator, DrawingTool } from '../chart/types'
import { formatCompact, formatPercent, formatPrice, formatRub, formatTime } from '../utils/format'
import { useToast } from '../components/Toast'
import { SymbolPicker } from '../components/SymbolPicker'
import { IndicatorsModal } from '../components/IndicatorsModal'

type KChart = NonNullable<ReturnType<typeof init>>

interface ChartPageProps {
  settings: Settings
  rubRate: UsdtRubRate | null
  onUpdateSettings: (patch: SettingsPatch) => Promise<Settings | null>
}

interface TickerState {
  source: SymbolInfo['source']
  price: number
  change: number
  volume: number
  precision: number
}

const TIMEFRAMES: Interval[] = ['1m', '5m', '15m', '1h', '4h', '1d', '1w']
const MAX_HISTORY = 60

function intervalToPeriod(interval: Interval): Period {
  switch (interval) {
    case '1m':
      return { span: 1, type: 'minute' }
    case '5m':
      return { span: 5, type: 'minute' }
    case '15m':
      return { span: 15, type: 'minute' }
    case '1h':
      return { span: 1, type: 'hour' }
    case '4h':
      return { span: 4, type: 'hour' }
    case '1d':
      return { span: 1, type: 'day' }
    case '1w':
      return { span: 1, type: 'week' }
  }
}

function periodToInterval(period: Period): Interval | null {
  const key = `${period.span}${period.type}`
  const map: Record<string, Interval> = {
    '1minute': '1m',
    '5minute': '5m',
    '15minute': '15m',
    '1hour': '1h',
    '4hour': '4h',
    '1day': '1d',
    '1week': '1w'
  }
  return map[key] ?? null
}

function isDrawingOverlay(overlay: unknown): boolean {
  const candidate = overlay as { isDrawing?: () => boolean; currentStep?: number }
  if (typeof candidate.isDrawing === 'function') {
    return candidate.isDrawing()
  }
  return typeof candidate.currentStep === 'number' && candidate.currentStep !== -1
}

function snapshotOverlays(chart: KChart): SavedOverlay[] {
  return chart
    .getOverlays()
    .filter((overlay) => !isDrawingOverlay(overlay))
    .map((overlay) => ({
      name: overlay.name,
      points: overlay.points.map((point) => ({
        timestamp: typeof point.timestamp === 'number' ? point.timestamp : undefined,
        value: typeof point.value === 'number' ? point.value : undefined
      })),
      styles: overlay.styles ?? undefined,
      extendData: overlay.extendData,
      visible: overlay.visible,
      lock: overlay.lock,
      zLevel: overlay.zLevel
    }))
}

function captureState(chart: KChart, indicators: ActiveIndicator[]): ChartSaveState {
  return {
    overlays: snapshotOverlays(chart),
    indicators: indicators.map<SavedIndicator>((indicator) => ({
      name: indicator.name,
      calcParams: indicator.calcParams,
      pane: indicator.pane,
      visible: true
    }))
  }
}

function cleanError(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  return text
    .replace(/^Error invoking remote method '[^']+':\s*/i, '')
    .replace(/^Error:\s*/i, '')
    .trim()
}

function createOverlayRaw(chart: KChart, config: Record<string, unknown>): string | null {
  return chart.createOverlay(config as never) as string | null
}

function tuneIndicatorPane(chart: KChart, indicatorId: string, height = 112): void {
  const indicator = chart.getIndicators({ id: indicatorId })[0]
  if (!indicator || indicator.paneId === 'candle_pane') {
    return
  }
  chart.setPaneOptions({ id: indicator.paneId, height, minHeight: 72 })
}

interface OverlayCallbacks {
  onChange: () => void
  onEditNote?: (overlayId: string, currentText: string) => void
}

function createSavedOverlay(chart: KChart, saved: SavedOverlay, callbacks: OverlayCallbacks): void {
  const config: Record<string, unknown> = {
    name: saved.name,
    points: saved.points,
    styles: saved.styles,
    extendData: saved.extendData,
    visible: saved.visible !== false,
    lock: saved.lock === true,
    zLevel: saved.zLevel,
    mode: 'weak_magnet',
    onRemoved: () => callbacks.onChange(),
    onPressedMoveEnd: () => callbacks.onChange()
  }
  if (saved.name === 'note') {
    config.onDoubleClick = (event: { overlay: { id: string; extendData?: unknown } }) => {
      const current = typeof event.overlay.extendData === 'string' ? event.overlay.extendData : ''
      callbacks.onEditNote?.(event.overlay.id, current)
    }
  }
  createOverlayRaw(chart, config)
}

export function ChartPage({ settings, rubRate, onUpdateSettings }: ChartPageProps): React.JSX.Element {
  const { showToast } = useToast()
  const toastRef = useRef(showToast)
  toastRef.current = showToast

  const [symbol, setSymbol] = useState(settings.defaultSymbol)
  const [interval, setInterval] = useState<Interval>(settings.defaultInterval)
  const [symbolInfo, setSymbolInfo] = useState<SymbolInfo | null>(null)
  const [ticker, setTicker] = useState<TickerState | null>(null)
  const [dataLoading, setDataLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdate, setLastUpdate] = useState<number | null>(null)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [indicatorsOpen, setIndicatorsOpen] = useState(false)
  const [activeIndicators, setActiveIndicators] = useState<ActiveIndicator[]>([])
  const [activeTool, setActiveTool] = useState<DrawingTool>('none')
  const [undoCount, setUndoCount] = useState(0)
  const [redoCount, setRedoCount] = useState(0)
  const [overlayCount, setOverlayCount] = useState(0)

  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<KChart | null>(null)
  const themeRef = useRef(settings.theme)
  const theme = settings.theme
  themeRef.current = theme

  const symbolRef = useRef(symbol)
  symbolRef.current = symbol
  const intervalRef = useRef(interval)
  intervalRef.current = interval
  const symbolInfoRef = useRef<SymbolInfo | null>(symbolInfo)
  symbolInfoRef.current = symbolInfo
  const keyRef = useRef<string | null>(null)
  const pendingKeyRef = useRef<string | null>(null)
  const appliedKeyRef = useRef<string | null>(null)
  const activeIndicatorsRef = useRef<ActiveIndicator[]>([])
  activeIndicatorsRef.current = activeIndicators
  const activeToolRef = useRef<DrawingTool>('none')
  const isRestoringRef = useRef(false)
  const isDisposedRef = useRef(false)
  const saveTimerRef = useRef<number | null>(null)
  const liveCleanupRef = useRef<(() => void) | null>(null)
  const historyRef = useRef<string[]>([])
  const redoRef = useRef<string[]>([])
  const applyStateRef = useRef<((key: string) => void) | null>(null)
  const overlayChangedRef = useRef<(() => void) | null>(null)
  const editNoteRef = useRef<((id: string, text: string) => void) | null>(null)
  const beginToolRef = useRef<((tool: DrawingTool) => void) | null>(null)
  const retryRef = useRef<(() => void) | null>(null)
  const keyboardRef = useRef<{ undo: () => void; redo: () => void; cancel: () => void } | null>(null)

  const persistNow = (key = keyRef.current): void => {
    const chart = chartRef.current
    if (!chart || !key || isDisposedRef.current) {
      return
    }
    const state = captureState(chart, activeIndicatorsRef.current)
    void window.api.market.saveChartState(key, state).catch((saveError) => {
      console.warn('Не удалось сохранить состояние графика', saveError)
    })
  }

  const scheduleSave = (): void => {
    if (isRestoringRef.current) {
      return
    }
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current)
    }
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null
      persistNow()
    }, 350)
  }

  const applyOverlaySnapshot = (saved: SavedOverlay[]): void => {
    const chart = chartRef.current
    if (!chart) {
      return
    }
    isRestoringRef.current = true
    chart.removeOverlay()
    for (const overlay of saved) {
      createSavedOverlay(chart, overlay, {
        onChange: () => overlayChangedRef.current?.(),
        onEditNote: (id, currentText) => editNoteRef.current?.(id, currentText)
      })
    }
    isRestoringRef.current = false
  }

  const commitHistory = (): void => {
    if (isRestoringRef.current) {
      return
    }
    const chart = chartRef.current
    if (!chart) {
      return
    }
    const snapshot = JSON.stringify(snapshotOverlays(chart))
    const parsedLength = (JSON.parse(snapshot) as SavedOverlay[]).length
    setOverlayCount(parsedLength)
    const history = historyRef.current
    if (history.length === 0) {
      history.push(snapshot)
    } else if (history[history.length - 1] !== snapshot) {
      history.push(snapshot)
      if (history.length > MAX_HISTORY) {
        history.shift()
      }
      redoRef.current = []
      setRedoCount(0)
    }
    setUndoCount(Math.max(0, history.length - 1))
    scheduleSave()
  }

  const undo = (): void => {
    const history = historyRef.current
    if (history.length <= 1) {
      return
    }
    const current = history.pop()
    if (current) {
      redoRef.current.push(current)
    }
    const target = history[history.length - 1]
    try {
      applyOverlaySnapshot(JSON.parse(target) as SavedOverlay[])
    } catch {
      return
    }
    setUndoCount(history.length - 1)
    setRedoCount(redoRef.current.length)
    setOverlayCount((JSON.parse(target) as SavedOverlay[]).length)
    scheduleSave()
  }

  const redo = (): void => {
    const target = redoRef.current.pop()
    if (!target) {
      return
    }
    historyRef.current.push(target)
    try {
      applyOverlaySnapshot(JSON.parse(target) as SavedOverlay[])
    } catch {
      return
    }
    setUndoCount(historyRef.current.length - 1)
    setRedoCount(redoRef.current.length)
    setOverlayCount((JSON.parse(target) as SavedOverlay[]).length)
    scheduleSave()
  }

  const editNote = (id: string, currentText: string): void => {
    const chart = chartRef.current
    if (!chart) {
      return
    }
    const next = window.prompt('Текст заметки:', currentText)
    if (next === null) {
      return
    }
    if (!next.trim()) {
      chart.removeOverlay({ id })
    } else {
      chart.overrideOverlay({ id, extendData: next.trim() })
    }
    commitHistory()
  }

  const cancelIncomplete = (): void => {
    const chart = chartRef.current
    if (!chart) {
      return
    }
    for (const overlay of chart.getOverlays()) {
      if (isDrawingOverlay(overlay)) {
        chart.removeOverlay({ id: overlay.id })
      }
    }
  }

  const beginTool = (tool: DrawingTool): void => {
    const chart = chartRef.current
    if (!chart || tool === 'none') {
      return
    }
    const callbacks = {
      mode: 'weak_magnet',
      onRemoved: () => overlayChangedRef.current?.(),
      onPressedMoveEnd: () => overlayChangedRef.current?.()
    }
    if (tool === 'note') {
      createOverlayRaw(chart, {
        ...callbacks,
        name: 'note',
        onDrawEnd: (event: { overlay: { id: string; extendData?: unknown } }) => {
          const text = window.prompt('Текст заметки:', '')
          if (!text || !text.trim()) {
            chart.removeOverlay({ id: event.overlay.id })
          } else {
            chart.overrideOverlay({ id: event.overlay.id, extendData: text.trim() })
          }
          activeToolRef.current = 'none'
          setActiveTool('none')
          commitHistory()
        }
      })
      return
    }

    createOverlayRaw(chart, {
      ...callbacks,
      name: tool,
      onDrawEnd: () => {
        commitHistory()
        if (activeToolRef.current === tool) {
          window.setTimeout(() => {
            if (activeToolRef.current === tool && !isDisposedRef.current) {
              beginToolRef.current?.(tool)
            }
          }, 60)
        }
      }
    })
  }

  const setTool = (tool: DrawingTool): void => {
    activeToolRef.current = tool
    setActiveTool(tool)
    cancelIncomplete()
    if (tool !== 'none') {
      beginTool(tool)
    }
  }

  overlayChangedRef.current = () => {
    if (isRestoringRef.current) {
      return
    }
    commitHistory()
  }
  editNoteRef.current = editNote
  beginToolRef.current = beginTool
  keyboardRef.current = {
    undo,
    redo,
    cancel: () => {
      activeToolRef.current = 'none'
      setActiveTool('none')
      cancelIncomplete()
    }
  }

  const retry = (): void => {
    setError(null)
    setDataLoading(true)
    appliedKeyRef.current = null
    const chart = chartRef.current
    if (chart && symbolInfoRef.current?.symbol === symbolRef.current) {
      pendingKeyRef.current = `${symbolRef.current}:${intervalRef.current}`
      chart.resetData()
      return
    }
    setSymbolInfo(null)
    symbolInfoRef.current = null
    void window.api.market
      .getSymbolInfo(symbolRef.current)
      .then((info) => {
        setSymbolInfo(info)
        symbolInfoRef.current = info
        setTicker({
          source: info.source,
          price: info.lastPrice,
          change: info.change24h,
          volume: info.volume24h,
          precision: info.pricePrecision
        })
      })
      .catch((loadError) => {
        setError(cleanError(loadError))
        setDataLoading(false)
      })
  }
  retryRef.current = retry

  // Инициализация графика — один раз.
  useEffect(() => {
    registerCustomChartParts()
    if (!containerRef.current) {
      return
    }
    const chart = init(containerRef.current, {
      locale: 'ru-RU',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
    })
    if (!chart) {
      return
    }
    chartRef.current = chart
    isDisposedRef.current = false
    chart.setStyles(getChartStyles(themeRef.current) as never)
    chart.setOffsetRightDistance(60)

    chart.setDataLoader({
      getBars: async ({ type, timestamp, symbol: loaderSymbol, period, callback }) => {
        const loaderInterval = periodToInterval(period)
        if (!loaderInterval) {
          callback([], false)
          return
        }
        try {
          const candles = await window.api.market.getCandles({
            symbol: loaderSymbol.ticker,
            interval: loaderInterval,
            before: type === 'forward' ? timestamp ?? undefined : undefined,
            limit: 1000
          })
          callback(candles as unknown as KLineData[], {
            forward: candles.length >= 1000,
            backward: false
          })
          if (type === 'init') {
            setDataLoading(false)
            setLastUpdate(Date.now())
            setError(null)
            const key = `${loaderSymbol.ticker}:${loaderInterval}`
            window.setTimeout(() => {
              if (!isDisposedRef.current) {
                applyStateRef.current?.(key)
              }
            }, 30)
          }
        } catch (loadError) {
          callback([], false)
          if (type === 'init') {
            setDataLoading(false)
            setError(cleanError(loadError))
          } else {
            toastRef.current(cleanError(loadError), 'error')
          }
        }
      },
      subscribeBar: ({ symbol: loaderSymbol, period, callback }) => {
        liveCleanupRef.current?.()
        const loaderInterval = periodToInterval(period)
        if (!loaderInterval) {
          return
        }
        let stopped = false
        const tick = async (): Promise<void> => {
          try {
            const candles = await window.api.market.getCandles({
              symbol: loaderSymbol.ticker,
              interval: loaderInterval,
              limit: 2
            })
            const last = candles[candles.length - 1]
            if (!stopped && last) {
              callback(last as unknown as KLineData)
              setLastUpdate(Date.now())
            }
          } catch {
            // Временные сбои живого обновления не показываем поверх графика.
          }
        }
        void tick()
        const timer = window.setInterval(() => {
          void tick()
        }, 3000)
        liveCleanupRef.current = () => {
          stopped = true
          window.clearInterval(timer)
        }
      },
      unsubscribeBar: () => {
        liveCleanupRef.current?.()
        liveCleanupRef.current = null
      }
    })

    return () => {
      liveCleanupRef.current?.()
      liveCleanupRef.current = null
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
      persistNow()
      isDisposedRef.current = true
      dispose(chart)
      chartRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Загрузка метаданных выбранной пары.
  useEffect(() => {
    let cancelled = false
    const cached = symbolInfoRef.current
    if (cached?.symbol === symbol) {
      setDataLoading(true)
      return () => {
        cancelled = true
      }
    }
    setDataLoading(true)
    setError(null)
    void window.api.market
      .getSymbolInfo(symbol)
      .then((info) => {
        if (cancelled) {
          return
        }
        setSymbolInfo(info)
        symbolInfoRef.current = info
        setTicker({
          source: info.source,
          price: info.lastPrice,
          change: info.change24h,
          volume: info.volume24h,
          precision: info.pricePrecision
        })
      })
      .catch((loadError) => {
        if (!cancelled) {
          setSymbolInfo(null)
          symbolInfoRef.current = null
          setError(cleanError(loadError))
          setDataLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [symbol])

  // Смена пары или таймфрейма.
  useEffect(() => {
    const chart = chartRef.current
    if (!chart || !symbolInfo || symbolInfo.symbol !== symbol) {
      return
    }
    const key = `${symbol}:${interval}`
    if (keyRef.current === key) {
      return
    }
    if (keyRef.current) {
      persistNow(keyRef.current)
    }
    keyRef.current = key
    pendingKeyRef.current = key
    appliedKeyRef.current = null
    setDataLoading(true)
    setError(null)
    setLastUpdate(null)

    isRestoringRef.current = true
    chart.removeOverlay()
    for (const indicator of activeIndicatorsRef.current) {
      chart.removeIndicator({ id: indicator.id })
    }
    activeIndicatorsRef.current = []
    setActiveIndicators([])
    isRestoringRef.current = false
    historyRef.current = []
    redoRef.current = []
    setUndoCount(0)
    setRedoCount(0)
    setOverlayCount(0)
    activeToolRef.current = 'none'
    setActiveTool('none')

    chart.setPeriod(intervalToPeriod(interval))
    chart.setSymbol({
      ticker: symbol,
      pricePrecision: symbolInfo.pricePrecision,
      volumePrecision: symbolInfo.volumePrecision
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, interval, symbolInfo])

  // Применение сохранённых рисунков и индикаторов после загрузки данных.
  const applyStateForKey = async (key: string): Promise<void> => {
    const chart = chartRef.current
    if (!chart || pendingKeyRef.current !== key || appliedKeyRef.current === key) {
      return
    }
    appliedKeyRef.current = key
    let state: ChartSaveState | null = null
    try {
      state = await window.api.market.getChartState(key)
    } catch {
      state = null
    }
    if (isDisposedRef.current || pendingKeyRef.current !== key || !chartRef.current) {
      return
    }
    isRestoringRef.current = true
    chart.removeOverlay()
    for (const indicator of activeIndicatorsRef.current) {
      chart.removeIndicator({ id: indicator.id })
    }
    const nextIndicators: ActiveIndicator[] = []

    if (state && state.indicators.length > 0) {
      for (const item of state.indicators) {
        const meta = INDICATOR_MAP.get(item.name)
        if (!meta) {
          continue
        }
        const params = Array.isArray(item.calcParams) ? item.calcParams : meta.calcParams
        const id =
          meta.pane === 'candle'
            ? chart.createIndicator({ name: item.name, calcParams: params, paneId: 'candle_pane' }, true)
            : chart.createIndicator({ name: item.name, calcParams: params })
        if (id) {
          nextIndicators.push({ id, name: item.name, calcParams: params, pane: meta.pane })
          if (meta.pane === 'separate') {
            tuneIndicatorPane(chart, id)
          }
        }
      }
    } else if (!state) {
      const volume = INDICATOR_MAP.get('VOL')
      if (volume) {
        const id = chart.createIndicator({ name: 'VOL', calcParams: volume.calcParams })
        if (id) {
          nextIndicators.push({ id, name: 'VOL', calcParams: volume.calcParams, pane: 'separate' })
          tuneIndicatorPane(chart, id)
        }
      }
    }

    activeIndicatorsRef.current = nextIndicators
    setActiveIndicators(nextIndicators)

    if (state) {
      for (const overlay of state.overlays) {
        createSavedOverlay(chart, overlay, {
          onChange: () => overlayChangedRef.current?.(),
          onEditNote: (id, currentText) => editNoteRef.current?.(id, currentText)
        })
      }
    }
    isRestoringRef.current = false

    const snapshot = JSON.stringify(snapshotOverlays(chart))
    historyRef.current = [snapshot]
    redoRef.current = []
    setUndoCount(0)
    setRedoCount(0)
    setOverlayCount((JSON.parse(snapshot) as SavedOverlay[]).length)
    if (!state) {
      scheduleSave()
    }
  }
  applyStateRef.current = (key) => {
    void applyStateForKey(key)
  }

  // Живая цена в шапке.
  useEffect(() => {
    if (!symbolInfo) {
      return
    }
    let cancelled = false
    const load = async (): Promise<void> => {
      try {
        const info = await window.api.market.getSymbolInfo(symbol)
        if (!cancelled) {
          setTicker({
            source: info.source,
            price: info.lastPrice,
            change: info.change24h,
            volume: info.volume24h,
            precision: info.pricePrecision
          })
        }
      } catch {
        // не критично
      }
    }
    void load()
    const timer = window.setInterval(() => {
      void load()
    }, 15_000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, symbolInfo?.symbol])

  // Тема графика.
  useEffect(() => {
    chartRef.current?.setStyles(getChartStyles(settings.theme) as never)
  }, [settings.theme])

  // Запоминаем последнюю пару и таймфрейм.
  useEffect(() => {
    if (settings.defaultSymbol !== symbol || settings.defaultInterval !== interval) {
      void onUpdateSettings({ defaultSymbol: symbol, defaultInterval: interval })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [symbol, interval, settings.defaultSymbol, settings.defaultInterval])

  // Горячие клавиши.
  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        return
      }
      if (target?.isContentEditable) {
        return
      }
      if (event.key === 'Escape') {
        keyboardRef.current?.cancel()
        return
      }
      if (event.ctrlKey || event.metaKey) {
        if (event.key.toLowerCase() === 'z' && !event.shiftKey) {
          event.preventDefault()
          keyboardRef.current?.undo()
        } else if (event.key.toLowerCase() === 'y' || (event.key.toLowerCase() === 'z' && event.shiftKey)) {
          event.preventDefault()
          keyboardRef.current?.redo()
        }
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const selectSymbol = (info: SymbolInfo): void => {
    setSymbolInfo(info)
    symbolInfoRef.current = info
    setTicker({
      source: info.source,
      price: info.lastPrice,
      change: info.change24h,
      volume: info.volume24h,
      precision: info.pricePrecision
    })
    setSymbol(info.symbol)
    setPickerOpen(false)
  }

  const toggleFavorite = (target: string): void => {
    const favorites = settings.favoriteSymbols.includes(target)
      ? settings.favoriteSymbols.filter((entry) => entry !== target)
      : [...settings.favoriteSymbols, target]
    void onUpdateSettings({ favoriteSymbols: favorites })
  }

  const addIndicator = (meta: IndicatorMeta): void => {
    const chart = chartRef.current
    if (!chart || activeIndicatorsRef.current.some((entry) => entry.name === meta.name)) {
      return
    }
    const id =
      meta.pane === 'candle'
        ? chart.createIndicator({ name: meta.name, calcParams: meta.calcParams, paneId: 'candle_pane' }, true)
        : chart.createIndicator({ name: meta.name, calcParams: meta.calcParams })
    if (!id) {
      return
    }
    if (meta.pane === 'separate') {
      tuneIndicatorPane(chart, id)
    }
    const next = [...activeIndicatorsRef.current, { id, name: meta.name, calcParams: meta.calcParams, pane: meta.pane }]
    activeIndicatorsRef.current = next
    setActiveIndicators(next)
    scheduleSave()
  }

  const removeIndicator = (id: string): void => {
    const chart = chartRef.current
    if (!chart) {
      return
    }
    chart.removeIndicator({ id })
    const next = activeIndicatorsRef.current.filter((entry) => entry.id !== id)
    activeIndicatorsRef.current = next
    setActiveIndicators(next)
    scheduleSave()
  }

  const updateIndicatorParams = (id: string, params: number[]): void => {
    const chart = chartRef.current
    if (!chart) {
      return
    }
    const indicator = activeIndicatorsRef.current.find((entry) => entry.id === id)
    if (!indicator) {
      return
    }
    chart.overrideIndicator({ id, name: indicator.name, calcParams: params })
    const next = activeIndicatorsRef.current.map((entry) =>
      entry.id === id ? { ...entry, calcParams: params } : entry
    )
    activeIndicatorsRef.current = next
    setActiveIndicators(next)
    scheduleSave()
  }

  const clearAllOverlays = (): void => {
    if (overlayCount === 0) {
      return
    }
    if (!window.confirm('Удалить все рисунки на этом графике?')) {
      return
    }
    const chart = chartRef.current
    if (!chart) {
      return
    }
    isRestoringRef.current = true
    chart.removeOverlay()
    isRestoringRef.current = false
    commitHistory()
    setTool('none')
  }

  const takeScreenshot = async (): Promise<void> => {
    const chart = chartRef.current
    if (!chart) {
      return
    }
    try {
      const background = settings.theme === 'dark' ? '#0a0d12' : '#ffffff'
      const dataUrl = chart.getConvertPictureUrl(true, 'png', background)
      const date = new Date().toISOString().slice(0, 10)
      const path = await window.api.app.saveScreenshot(dataUrl, `CryptoLens-${symbol}-${interval}-${date}`)
      if (path) {
        showToast(`Снимок сохранён: ${path}`, 'success', 7000)
      }
    } catch (screenshotError) {
      showToast(cleanError(screenshotError), 'error')
    }
  }

  const baseAsset = symbolInfo?.baseAsset ?? symbol.replace(/USDT$/, '')
  const quoteAsset = symbolInfo?.quoteAsset ?? 'USDT'
  const price = ticker?.price ?? symbolInfo?.lastPrice
  const change = ticker?.change ?? symbolInfo?.change24h
  const precision = ticker?.precision ?? symbolInfo?.pricePrecision ?? 2
  const source = ticker?.source ?? symbolInfo?.source
  const isFavorite = settings.favoriteSymbols.includes(symbol)

  return (
    <div className="chart-page">
      <div className="chart-toolbar">
        <button className="symbol-switcher" onClick={() => setPickerOpen(true)}>
          <span className="symbol-pair">
            <strong>{baseAsset}</strong>
            <span>/{quoteAsset}</span>
          </span>
          <ChevronDown size={15} />
        </button>

        <div className="ticker-block">
          <span className="ticker-price">{price !== undefined ? formatPrice(price, precision) : '—'}</span>
          <span className={`ticker-change ${(change ?? 0) >= 0 ? 'positive' : 'negative'}`}>
            {change !== undefined ? formatPercent(change) : '—'}
          </span>
          {rubRate && price !== undefined ? (
            <span className="ticker-rub" title={`${rubRate.source}: 1 USDT = ${formatPrice(rubRate.rate, 2)} ₽`}>
              ≈ {formatRub(price * rubRate.rate)}
            </span>
          ) : null}
        </div>

        <div className="ticker-extra">
          {symbolInfo ? (
            <>
              <span>24ч {formatCompact(ticker?.volume ?? symbolInfo.volume24h)}</span>
              <span className={`source-label source-${symbolInfo.source}`}>{symbolInfo.source === 'bybit' ? 'Bybit' : 'Binance'} · спот</span>
            </>
          ) : null}
        </div>

        <div className="timeframe-group">
          {TIMEFRAMES.map((value) => (
            <button
              key={value}
              className={interval === value ? 'active' : ''}
              onClick={() => setInterval(value)}
              title={`Таймфрейм ${INTERVAL_LABELS[value]}`}
            >
              {INTERVAL_LABELS[value]}
            </button>
          ))}
        </div>

        <div className="toolbar-spacer" />

        <button
          className={`icon-button ${isFavorite ? 'favorite-active' : ''}`}
          onClick={() => toggleFavorite(symbol)}
          title={isFavorite ? 'Убрать из избранного' : 'Добавить в избранное'}
        >
          {isFavorite ? <Star size={17} fill="currentColor" /> : <StarOff size={17} />}
        </button>
        <button className="toolbar-button" onClick={() => setIndicatorsOpen(true)}>
          <SlidersHorizontal size={16} />
          <span>Индикаторы</span>
          {activeIndicators.length > 0 ? <span className="count-badge">{activeIndicators.length}</span> : null}
        </button>
        <button className="icon-button" onClick={() => void takeScreenshot()} title="Сохранить снимок графика">
          <Camera size={17} />
        </button>
      </div>

      <div className="chart-area">
        <div ref={containerRef} className="chart-canvas" />

        <div className="drawing-rail">
          <RailButton icon={<MousePointer2 size={16} />} label="Курсор" active={activeTool === 'none'} onClick={() => setTool('none')} />
          <div className="rail-separator" />
          <RailButton icon={<TrendingUp size={16} />} label="Трендовая линия" active={activeTool === 'segment'} onClick={() => setTool('segment')} />
          <RailButton icon={<Minus size={16} />} label="Горизонтальная линия" active={activeTool === 'horizontalStraightLine'} onClick={() => setTool('horizontalStraightLine')} />
          <RailButton icon={<MoveUpRight size={16} />} label="Луч" active={activeTool === 'rayLine'} onClick={() => setTool('rayLine')} />
          <RailButton icon={<AlignJustify size={16} />} label="Канал" active={activeTool === 'priceChannelLine'} onClick={() => setTool('priceChannelLine')} />
          <RailButton icon={<Ruler size={16} />} label="Фибоначчи" active={activeTool === 'fibonacciLine'} onClick={() => setTool('fibonacciLine')} />
          <RailButton icon={<Square size={16} />} label="Прямоугольник" active={activeTool === 'rect'} onClick={() => setTool('rect')} />
          <RailButton icon={<Pencil size={16} />} label="Кисть" active={activeTool === 'brush'} onClick={() => setTool('brush')} />
          <RailButton icon={<Type size={16} />} label="Текст" active={activeTool === 'note'} onClick={() => setTool('note')} />
          <div className="rail-separator" />
          <RailButton icon={<Undo2 size={16} />} label="Отменить (Ctrl+Z)" disabled={undoCount === 0} onClick={undo} />
          <RailButton icon={<Redo2 size={16} />} label="Повторить (Ctrl+Y)" disabled={redoCount === 0} onClick={redo} />
          <RailButton icon={<Trash2 size={16} />} label="Удалить все рисунки" disabled={overlayCount === 0} danger onClick={clearAllOverlays} />
        </div>

        {dataLoading ? (
          <div className="chart-overlay">
            <Loader2 size={22} className="spin" />
            <span>Загружаю график…</span>
          </div>
        ) : null}

        {error ? (
          <div className="chart-overlay error">
            <span>{error}</span>
            <button className="secondary-button" onClick={() => retryRef.current?.()}>
              <RefreshCw size={15} />
              Повторить
            </button>
          </div>
        ) : null}
      </div>

      <div className="chart-statusbar">
        <div className="status-left">
          <span className={`status-dot ${error ? 'bad' : ''}`} />
          {error ? 'Нет соединения с биржей' : source ? `Данные: ${source === 'bybit' ? 'Bybit' : 'Binance'}` : 'Подключение…'}
          <span className="status-separator">·</span>
          <span>Свечи обновляются каждые 3 сек.</span>
        </div>
        <div className="status-right">
          {rubRate ? <span>1 USDT = {formatRub(rubRate.rate, 2)}</span> : null}
          {rubRate ? <span className="status-separator">·</span> : null}
          <span>Рисунки сохраняются автоматически</span>
          <span className="status-separator">·</span>
          <span>{lastUpdate ? `Обновлено в ${formatTime(lastUpdate)}` : 'Ожидание данных'}</span>
        </div>
      </div>

      <SymbolPicker
        open={pickerOpen}
        currentSymbol={symbol}
        favorites={settings.favoriteSymbols}
        rubRate={rubRate}
        onSelect={selectSymbol}
        onToggleFavorite={toggleFavorite}
        onClose={() => setPickerOpen(false)}
      />

      <IndicatorsModal
        open={indicatorsOpen}
        active={activeIndicators}
        onAdd={addIndicator}
        onRemove={removeIndicator}
        onUpdateParams={updateIndicatorParams}
        onClose={() => setIndicatorsOpen(false)}
      />
    </div>
  )
}

function RailButton({
  icon,
  label,
  active = false,
  disabled = false,
  danger = false,
  onClick
}: {
  icon: React.JSX.Element
  label: string
  active?: boolean
  disabled?: boolean
  danger?: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      className={`rail-button ${active ? 'active' : ''} ${danger ? 'danger' : ''}`}
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {icon}
    </button>
  )
}
