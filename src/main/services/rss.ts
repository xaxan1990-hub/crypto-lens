import Parser from 'rss-parser'
import type { NewsItem } from '@shared/types'
import type { NewsSourceConfig } from './news-sources'
import { fetchText } from './http'
import { articleId, canonicalizeUrl, decodeEntities, stripHtml } from './rss-utils'

type FeedItem = Parser.Item & {
  contentEncoded?: unknown
  dcDate?: unknown
  mediaContent?: unknown
  mediaThumbnail?: unknown
}

const parser = new Parser({
  timeout: 20_000,
  customFields: {
    item: [
      ['content:encoded', 'contentEncoded', { keepArray: true }],
      ['dc:date', 'dcDate', { keepArray: true }],
      ['media:content', 'mediaContent', { keepArray: true }],
      ['media:thumbnail', 'mediaThumbnail', { keepArray: true }]
    ]
  }
})

const toArray = (value: unknown): unknown[] => {
  if (Array.isArray(value)) {
    return value
  }
  if (value === undefined || value === null) {
    return []
  }
  return [value]
}

const attrOf = (value: unknown): Record<string, unknown> | null => {
  if (value && typeof value === 'object' && '$' in value) {
    return (value as { $: Record<string, unknown> }).$ ?? null
  }
  return null
}

function extractImage(item: FeedItem, articleUrl: string): string | undefined {
  const candidates: string[] = []

  if (item.enclosure?.url && (!item.enclosure.type || item.enclosure.type.startsWith('image/'))) {
    candidates.push(item.enclosure.url)
  }

  for (const source of [item.mediaContent, item.mediaThumbnail]) {
    for (const entry of toArray(source)) {
      const attrs = attrOf(entry)
      if (attrs?.url && typeof attrs.url === 'string') {
        candidates.push(attrs.url)
      }
    }
  }

  for (const html of [...toArray(item.contentEncoded), item.content]) {
    if (typeof html !== 'string') {
      continue
    }
    const match = html.match(/<img[^>]+src=["']([^"']+)["']/i)
    if (match?.[1]) {
      candidates.push(decodeEntities(match[1]))
    }
  }

  for (const candidate of candidates) {
    try {
      const url = new URL(candidate, articleUrl)
      if (url.protocol === 'http:') {
        url.protocol = 'https:'
      }
      if (url.protocol === 'https:') {
        return url.toString()
      }
    } catch {
      // ignore
    }
  }
  return undefined
}

function pickDate(item: FeedItem): number {
  const candidates = [item.isoDate, item.pubDate, ...toArray(item.dcDate)]
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.length > 0) {
      const parsed = Date.parse(candidate)
      if (Number.isFinite(parsed)) {
        return parsed
      }
    }
  }
  return Date.now()
}

function firstString(value: unknown): string | null {
  if (typeof value === 'string') {
    return value
  }
  if (Array.isArray(value) && typeof value[0] === 'string') {
    return value[0]
  }
  return null
}

function pickSummary(item: FeedItem): string {
  const candidates = [
    item.contentSnippet,
    stripHtml(typeof item.content === 'string' ? item.content : undefined),
    stripHtml(firstString(item.contentEncoded))
  ]
  let best = ''
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > best.length) {
      best = candidate.trim()
    }
  }
  return best.replace(/\s+/g, ' ').slice(0, 1200).trim()
}

export async function fetchSourceItems(source: NewsSourceConfig): Promise<NewsItem[]> {
  const xml = await fetchText(source.url, {
    timeoutMs: 20_000,
    retries: 0,
    headers: {
      Accept: 'application/rss+xml, application/xml, text/xml, */*'
    }
  })
  const feed = await parser.parseString(xml)
  const items: NewsItem[] = []
  const now = Date.now()

  for (const rawItem of (feed.items ?? []) as FeedItem[]) {
    const title = stripHtml(rawItem.title)
    const url = canonicalizeUrl(rawItem.link ?? '', source.url)
    if (!title || !url) {
      continue
    }
    const publishedAt = Math.min(pickDate(rawItem), now + 3_600_000)
    const summary = pickSummary(rawItem)
    const imageUrl = extractImage(rawItem, url)
    items.push({
      id: articleId(url),
      sourceId: source.id,
      sourceName: source.name,
      sourceColor: source.color,
      lang: source.lang,
      originalTitle: title,
      title,
      originalSummary: summary,
      summary,
      url,
      imageUrl,
      publishedAt,
      fetchedAt: now,
      read: false,
      translation: source.lang === 'ru' ? 'none' : 'pending'
    })
  }

  return items.sort((a, b) => b.publishedAt - a.publishedAt).slice(0, 30)
}
