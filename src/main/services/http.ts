import { net } from 'electron'

const DEFAULT_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 CryptoLens/1.0',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'ru-RU,ru;q=0.9,en;q=0.8'
}

interface FetchOptions {
  timeoutMs?: number
  headers?: Record<string, string>
  retries?: number
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

async function fetchOnce(url: string, options: FetchOptions): Promise<Response> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs ?? 20_000)
  try {
    const response = await net.fetch(url, {
      signal: controller.signal,
      headers: { ...DEFAULT_HEADERS, ...options.headers },
      redirect: 'follow'
    })
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${response.statusText} — ${new URL(url).host}`)
    }
    return response
  } finally {
    clearTimeout(timeout)
  }
}

export async function fetchText(url: string, options: FetchOptions = {}): Promise<string> {
  const retries = options.retries ?? 1
  let lastError: unknown
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetchOnce(url, options)
      return await response.text()
    } catch (error) {
      lastError = error
      if (attempt < retries) {
        await sleep(500 * (attempt + 1))
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError))
}

export async function fetchJson<T>(url: string, options: FetchOptions = {}): Promise<T> {
  const text = await fetchText(url, {
    ...options,
    headers: {
      Accept: 'application/json',
      ...options.headers
    }
  })
  try {
    return JSON.parse(text) as T
  } catch {
    throw new Error(`Некорректный JSON от ${new URL(url).host}`)
  }
}
