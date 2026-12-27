import type { CalloutEvent } from './types'

export class CalloutDeduper {
  private readonly lastById = new Map<string, number>()
  private readonly lastByText = new Map<string, number>()

  constructor(private cooldownMs = 30_000) {}

  setCooldown(cooldownMs: number): void {
    this.cooldownMs = cooldownMs
  }

  reset(): void {
    this.lastById.clear()
    this.lastByText.clear()
  }

  filter(events: CalloutEvent[], now: number): CalloutEvent[] {
    const kept: CalloutEvent[] = []
    this.dropped = []
    for (const event of events) {
      const lastId = this.lastById.get(event.id) ?? Number.NEGATIVE_INFINITY
      const lastText = this.lastByText.get(event.text) ?? Number.NEGATIVE_INFINITY
      if (now - lastId < this.cooldownMs || now - lastText < this.cooldownMs) {
        this.dropped.push(event)
        continue
      }
      this.lastById.set(event.id, now)
      this.lastByText.set(event.text, now)
      kept.push(event)
    }
    return kept
  }

  dropped: CalloutEvent[] = []
}
