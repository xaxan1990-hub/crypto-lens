export interface NewsSourceConfig {
  id: string
  name: string
  url: string
  lang: 'en' | 'ru'
  color: string
}

export const NEWS_SOURCES: NewsSourceConfig[] = [
  {
    id: 'cointelegraph',
    name: 'Cointelegraph',
    url: 'https://cointelegraph.com/rss',
    lang: 'en',
    color: '#f7931a'
  },
  {
    id: 'coindesk',
    name: 'CoinDesk',
    url: 'https://www.coindesk.com/arc/outboundfeeds/rss/',
    lang: 'en',
    color: '#3b82f6'
  },
  {
    id: 'decrypt',
    name: 'Decrypt',
    url: 'https://decrypt.co/feed',
    lang: 'en',
    color: '#a855f7'
  },
  {
    id: 'theblock',
    name: 'The Block',
    url: 'https://www.theblock.co/rss.xml',
    lang: 'en',
    color: '#22d3ee'
  },
  {
    id: 'cryptopotato',
    name: 'CryptoPotato',
    url: 'https://cryptopotato.com/feed/',
    lang: 'en',
    color: '#f97316'
  },
  {
    id: 'bitcoinmagazine',
    name: 'Bitcoin Magazine',
    url: 'https://bitcoinmagazine.com/feed',
    lang: 'en',
    color: '#f2a900'
  },
  {
    id: 'beincrypto',
    name: 'BeInCrypto',
    url: 'https://beincrypto.com/feed/',
    lang: 'en',
    color: '#e11d48'
  },
  {
    id: 'newsbtc',
    name: 'NewsBTC',
    url: 'https://www.newsbtc.com/feed/',
    lang: 'en',
    color: '#0ea5e9'
  },
  {
    id: 'bitcoincom',
    name: 'Bitcoin.com',
    url: 'https://news.bitcoin.com/feed/',
    lang: 'en',
    color: '#10b981'
  },
  {
    id: 'thedefiant',
    name: 'The Defiant',
    url: 'https://thedefiant.io/api/feed',
    lang: 'en',
    color: '#8b5cf6'
  },
  {
    id: 'ambcrypto',
    name: 'AMBCrypto',
    url: 'https://ambcrypto.com/feed/',
    lang: 'en',
    color: '#f59e0b'
  },
  {
    id: 'utoday',
    name: 'UToday',
    url: 'https://u.today/rss',
    lang: 'en',
    color: '#14b8a6'
  },
  {
    id: 'coingape',
    name: 'CoinGape',
    url: 'https://coingape.com/feed/',
    lang: 'en',
    color: '#84cc16'
  },
  {
    id: 'forklog',
    name: 'ForkLog',
    url: 'https://forklog.com/rss',
    lang: 'ru',
    color: '#ef4444'
  },
  {
    id: 'incrypted',
    name: 'Incrypted',
    url: 'https://incrypted.com/rss/',
    lang: 'ru',
    color: '#6366f1'
  }
]

export const NEWS_SOURCE_MAP = new Map(NEWS_SOURCES.map((source) => [source.id, source]))
