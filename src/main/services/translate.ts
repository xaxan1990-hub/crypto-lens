import { createHash } from 'node:crypto'
import log from 'electron-log/main'
import type { TranslationTestResult } from '@shared/types'
import { fetchJson } from './http'
import { decodeEntities } from './rss-utils'
import type { SettingsService } from './settings'
import type { TranslationCache } from './translation-cache'

interface ArticleInput {
  title: string
  summary: string
}

interface ArticleTranslation {
  title: string
  summary: string
  provider: 'free' | 'ai'
  note?: string
}

interface OpenAiResponse {
  choices?: Array<{
    message?: {
      content?: string
    }
  }>
}

const SYSTEM_PROMPT = `Ты опытный финансовый переводчик и редактор криптовалютных новостей.
Переводи на естественный, живой русский язык, без кальки и машинного стиля.
Сохраняй без изменений тикеры (BTC, ETH, SOL и т.п.), числа, проценты, названия компаний, бирж и продуктов.
Не добавляй факты, которых нет в исходном тексте. Не используй кликбейт.
Если описание пустое или слишком короткое, сформулируй краткую суть на основе заголовка.
Ответ верни строго в формате JSON без markdown:
{"title":"перевод заголовка","summary":"краткая суть на русском, 1-3 предложения, не более 45 слов"}`

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

const hash = (value: string): string => createHash('sha1').update(value).digest('hex')

function splitText(text: string, maxLength: number): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim()
  if (normalized.length <= maxLength) {
    return normalized ? [normalized] : []
  }
  const sentences = normalized.split(/(?<=[.!?…])\s+/)
  const chunks: string[] = []
  let current = ''
  const pushCurrent = (): void => {
    if (current.trim()) {
      chunks.push(current.trim())
      current = ''
    }
  }
  for (const sentence of sentences) {
    if (!sentence) {
      continue
    }
    if (sentence.length > maxLength) {
      pushCurrent()
      let rest = sentence
      while (rest.length > maxLength) {
        let cut = rest.lastIndexOf(' ', maxLength)
        if (cut < maxLength * 0.6) {
          cut = maxLength
        }
        chunks.push(rest.slice(0, cut).trim())
        rest = rest.slice(cut).trim()
      }
      if (rest) {
        current = rest
      }
      continue
    }
    if (current.length + sentence.length + 1 > maxLength) {
      pushCurrent()
    }
    current = current ? `${current} ${sentence}` : sentence
  }
  pushCurrent()
  return chunks
}

function truncateWords(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text
  }
  const cut = text.lastIndexOf(' ', maxLength)
  return `${text.slice(0, cut > maxLength * 0.6 ? cut : maxLength).trim()}…`
}

export class TranslationService {
  constructor(
    private readonly settings: SettingsService,
    private readonly cache: TranslationCache
  ) {}

  async translateArticle(input: ArticleInput): Promise<ArticleTranslation> {
    const title = input.title.trim()
    const summary = input.summary.trim()
    if (!title) {
      return { title: '', summary: '', provider: 'free' }
    }
    const config = await this.settings.getTranslationConfig()

    if (config.provider === 'openai') {
      try {
        const result = await this.translateAi(title, summary, config.baseUrl, config.model, config.apiKey)
        return { ...result, provider: 'ai' }
      } catch (error) {
        log.warn('[translate] LLM недоступен, использую бесплатный перевод:', error)
        const fallback = await this.translateFreeArticle(title, summary)
        return {
          ...fallback,
          provider: 'free',
          note: 'Нейросеть недоступна — использован машинный перевод'
        }
      }
    }

    const fallback = await this.translateFreeArticle(title, summary)
    return { ...fallback, provider: 'free' }
  }

  async testTranslation(): Promise<TranslationTestResult> {
    const config = await this.settings.getTranslationConfig()
    const sampleTitle = 'Bitcoin rallies as spot ETF inflows accelerate'
    const sampleSummary = 'Bitcoin rose above $100,000 on Thursday, driven by record inflows into spot exchange-traded funds.'
    try {
      if (config.provider === 'openai') {
        const result = await this.translateAi(
          sampleTitle,
          sampleSummary,
          config.baseUrl,
          config.model,
          config.apiKey,
          true
        )
        return {
          ok: true,
          provider: 'openai',
          sample: `${result.title}\n\n${result.summary}`
        }
      }
      const title = await this.translateFreeText(sampleTitle, true)
      return { ok: true, provider: 'free', sample: title }
    } catch (error) {
      return {
        ok: false,
        provider: config.provider,
        error: error instanceof Error ? error.message : String(error)
      }
    }
  }

  private async translateFreeArticle(title: string, summary: string): Promise<Omit<ArticleTranslation, 'provider'>> {
    const translatedTitle = await this.translateFreeText(title)
    const translatedSummary = summary ? await this.translateFreeText(summary) : ''
    return {
      title: translatedTitle,
      summary: truncateWords(translatedSummary, 900)
    }
  }

  private async translateFreeText(text: string, bypassCache = false): Promise<string> {
    const normalized = text.trim()
    if (!normalized) {
      return ''
    }
    const key = `free:v1:${hash(normalized)}`
    if (!bypassCache) {
      const cached = await this.cache.get(key)
      if (cached) {
        return cached
      }
    }
    const translated = await this.freeProviderChain(normalized)
    if (!bypassCache) {
      await this.cache.set(key, translated)
    }
    return translated
  }

  private async freeProviderChain(text: string): Promise<string> {
    const errors: string[] = []

    try {
      const result = await this.translateChunks(text, 1200, async (chunk) => {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ru&dt=t&q=${encodeURIComponent(chunk)}`
        const data = await fetchJson<unknown[]>(url, { timeoutMs: 20_000 })
        const segments = Array.isArray(data[0]) ? (data[0] as unknown[][]) : []
        const translated = segments
          .map((segment) => (Array.isArray(segment) && typeof segment[0] === 'string' ? segment[0] : ''))
          .join('')
          .trim()
        if (!translated) {
          throw new Error('Пустой ответ Google Translate')
        }
        return translated
      })
      return result
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error))
      log.warn('[translate] Google Translate недоступен:', error)
    }

    try {
      const result = await this.translateChunks(text, 450, async (chunk) => {
        const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=en|ru`
        const data = await fetchJson<{
          responseStatus: number | string
          responseData?: { translatedText?: string }
        }>(url, { timeoutMs: 20_000 })
        const status = Number(data.responseStatus)
        const translated = decodeEntities(data.responseData?.translatedText ?? '').trim()
        if (status !== 200 || !translated) {
          throw new Error('MyMemory не смог перевести текст')
        }
        return translated
      })
      return result
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error))
      log.warn('[translate] MyMemory недоступен:', error)
    }

    for (const instance of ['https://lingva.ml', 'https://lingva.garudalinux.org']) {
      try {
        const result = await this.translateChunks(text, 900, async (chunk) => {
          const data = await fetchJson<{ translation?: string }>(
            `${instance}/api/v1/en/ru/${encodeURIComponent(chunk)}`,
            { timeoutMs: 20_000 }
          )
          const translated = data.translation?.trim()
          if (!translated) {
            throw new Error('Пустой ответ Lingva')
          }
          return translated
        })
        return result
      } catch (error) {
        errors.push(error instanceof Error ? error.message : String(error))
      }
    }

    throw new Error(`Бесплатный переводчик недоступен: ${errors.slice(-2).join('; ')}`)
  }

  private async translateChunks(
    text: string,
    maxLength: number,
    translateChunk: (chunk: string) => Promise<string>
  ): Promise<string> {
    const chunks = splitText(text, maxLength)
    const translated: string[] = []
    for (const chunk of chunks) {
      translated.push(await translateChunk(chunk))
      if (chunks.length > 1) {
        await sleep(200)
      }
    }
    return translated.join(' ').trim()
  }

  private async translateAi(
    title: string,
    summary: string,
    baseUrl: string,
    model: string,
    apiKey: string | null,
    bypassCache = false
  ): Promise<{ title: string; summary: string }> {
    if (!baseUrl || !model) {
      throw new Error('Не указан адрес API или модель')
    }
    const key = `ai:v2:${model}:${hash(`${title}\n${summary}`)}`
    if (!bypassCache) {
      const cached = await this.cache.get(key)
      if (cached) {
        try {
          const parsed = JSON.parse(cached) as { title?: string; summary?: string }
          if (parsed.title && parsed.summary) {
            return { title: parsed.title, summary: parsed.summary }
          }
        } catch {
          // повреждённый кэш игнорируем
        }
      }
    }

    const url = new URL(baseUrl)
    if (url.pathname === '/' || url.pathname === '') {
      url.pathname = '/v1'
    }
    let endpoint = url.toString().replace(/\/+$/, '')
    if (!endpoint.endsWith('/chat/completions')) {
      endpoint = `${endpoint}/chat/completions`
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json'
    }
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`
    }

    const body = {
      model,
      temperature: 0.2,
      max_tokens: 600,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        {
          role: 'user',
          content: `Заголовок: ${title}\n\nОписание: ${summary || '(описание отсутствует)'}`
        }
      ]
    }

    const response = await fetchJson<OpenAiResponse>(endpoint, {
      timeoutMs: 60_000,
      retries: 1,
      headers
    })
    const content = response.choices?.[0]?.message?.content?.trim()
    if (!content) {
      throw new Error('Модель вернула пустой ответ')
    }
    const jsonMatch = content.match(/\{[\s\S]*\}/)
    let parsed: { title?: unknown; summary?: unknown }
    try {
      parsed = JSON.parse(jsonMatch?.[0] ?? content) as { title?: unknown; summary?: unknown }
    } catch {
      throw new Error('Модель вернула ответ не в формате JSON')
    }
    const translatedTitle = typeof parsed.title === 'string' ? parsed.title.trim() : ''
    const translatedSummary = typeof parsed.summary === 'string' ? parsed.summary.trim() : ''
    if (!translatedTitle) {
      throw new Error('Модель не вернула перевод заголовка')
    }
    const result = {
      title: translatedTitle.slice(0, 400),
      summary: truncateWords(translatedSummary || translatedTitle, 900)
    }
    if (!bypassCache) {
      await this.cache.set(key, JSON.stringify(result))
    }
    return result
  }
}
