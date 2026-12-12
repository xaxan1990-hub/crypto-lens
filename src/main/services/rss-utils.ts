import { createHash } from 'node:crypto'

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '–',
  mdash: '—',
  laquo: '«',
  raquo: '»',
  hellip: '…',
  rsquo: '’',
  lsquo: '‘',
  ldquo: '“',
  rdquo: '”'
}

export function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === '#') {
      const isHex = entity[1]?.toLowerCase() === 'x'
      const code = Number.parseInt(isHex ? entity.slice(2) : entity.slice(1), isHex ? 16 : 10)
      if (Number.isFinite(code)) {
        try {
          return String.fromCodePoint(code)
        } catch {
          return match
        }
      }
      return match
    }
    return ENTITIES[entity.toLowerCase()] ?? match
  })
}

export function stripHtml(html: string | undefined | null): string {
  if (!html) {
    return ''
  }
  const withoutBlocks = String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, ' ')
  return decodeEntities(withoutBlocks.replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
}

export function canonicalizeUrl(rawUrl: string, base?: string): string | null {
  try {
    const url = new URL(rawUrl, base)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return null
    }
    const removeParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'ref', 'source']
    for (const param of removeParams) {
      url.searchParams.delete(param)
    }
    url.hash = ''
    if (url.pathname.length > 1) {
      url.pathname = url.pathname.replace(/\/+$/, '')
    }
    const sorted = [...url.searchParams.entries()].sort((a, b) => a[0].localeCompare(b[0]))
    url.search = ''
    for (const [key, value] of sorted) {
      url.searchParams.append(key, value)
    }
    return url.toString()
  } catch {
    return null
  }
}

export function articleId(url: string): string {
  return createHash('sha1').update(url).digest('hex')
}

export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
