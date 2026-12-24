import type { GravesApi } from './index'

declare global {
  interface Window {
    graves: GravesApi
  }
}

export {}
