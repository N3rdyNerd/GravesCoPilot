import { normalizeSpeech } from './copilot/commands'

export class CommandDedupe {
  private last = ''
  private at = Number.NEGATIVE_INFINITY

  accept(text: string, now = Date.now(), windowMs = 1500): boolean {
    const key = normalizeSpeech(text)
    if (key && key === this.last && now - this.at < windowMs) return false
    this.last = key
    this.at = now
    return true
  }

  reset(): void {
    this.last = ''
    this.at = Number.NEGATIVE_INFINITY
  }
}
