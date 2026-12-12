export function formatPrice(value: number, precision: number): string {
  if (!Number.isFinite(value)) {
    return '—'
  }
  try {
    return new Intl.NumberFormat('ru-RU', {
      minimumFractionDigits: Math.min(8, Math.max(0, precision)),
      maximumFractionDigits: Math.min(8, Math.max(0, precision))
    }).format(value)
  } catch {
    return String(value)
  }
}

export function formatCompact(value: number): string {
  if (!Number.isFinite(value)) {
    return '—'
  }
  const abs = Math.abs(value)
  if (abs >= 1_000_000_000_000) {
    return `${(value / 1_000_000_000_000).toFixed(2).replace('.', ',')} трлн`
  }
  if (abs >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(2).replace('.', ',')} млрд`
  }
  if (abs >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(2).replace('.', ',')} млн`
  }
  if (abs >= 1_000) {
    return `${(value / 1_000).toFixed(1).replace('.', ',')} тыс.`
  }
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(value)
}

export function formatRub(value: number, maximumFractionDigits = 0): string {
  if (!Number.isFinite(value)) {
    return '—'
  }
  return `${new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits
  }).format(value)} ₽`
}

export function formatRubPrice(value: number): string {
  if (!Number.isFinite(value)) {
    return '—'
  }
  const digits = Math.abs(value) >= 1000 ? 0 : Math.abs(value) >= 1 ? 2 : Math.abs(value) >= 0.01 ? 4 : 6
  return formatRub(value, digits)
}

export function formatQuantity(value: number): string {
  if (!Number.isFinite(value)) {
    return '—'
  }
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 8
  }).format(value)
}

export function formatPercent(value: number): string {
  if (!Number.isFinite(value)) {
    return '—'
  }
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(2).replace('.', ',')}%`
}

export function formatNewsTime(timestamp: number): string {
  const date = new Date(timestamp)
  const diff = Date.now() - timestamp
  if (diff < 0) {
    return date.toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  }
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 1) {
    return 'только что'
  }
  if (minutes < 60) {
    return `${minutes} мин назад`
  }
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    return `${hours} ч назад`
  }
  if (hours < 48) {
    return 'вчера'
  }
  return date.toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleString('ru-RU', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit'
  })
}

export function formatChartPeriod(symbol: string, intervalLabel: string): string {
  return `${symbol} · ${intervalLabel}`
}
