import { describe, expect, it } from 'vitest'
import { articleId, canonicalizeUrl, decodeEntities, normalizeTitle, stripHtml } from './rss-utils'

describe('rss utils', () => {
  it('убирает HTML и декодирует сущности', () => {
    expect(stripHtml('<p>Hello&nbsp;<b>world</b> &amp; crypto</p>')).toBe('Hello world & crypto')
    expect(decodeEntities('&laquo;Биткоин&raquo; &mdash; $100&nbsp;000')).toBe('«Биткоин» — $100 000')
  })

  it('канонизирует ссылки и удаляет трекинг', () => {
    expect(
      canonicalizeUrl('https://example.com/news/article/?utm_source=rss&utm_medium=feed&b=2&a=1#comments')
    ).toBe('https://example.com/news/article?a=1&b=2')
  })

  it('строит стабильный id по ссылке', () => {
    expect(articleId('https://example.com/a')).toBe(articleId('https://example.com/a'))
    expect(articleId('https://example.com/a')).not.toBe(articleId('https://example.com/b'))
  })

  it('нормализует заголовок для дедупликации', () => {
    expect(normalizeTitle('Bitcoin: New High!')).toBe('bitcoin new high')
  })
})
