/// <reference types="vite/client" />

import type { CryptoLensApi } from '@shared/types'

declare global {
  interface Window {
    api: CryptoLensApi
  }
}

export {}
