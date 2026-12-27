import type { CalloutEvent, CopilotState } from './types'

const MILESTONES: Array<{ id: string; slot: string; at: number; text: string }> = [
  { id: 'qt-eta-quantum_eta_5m', slot: 'quantum_eta_5m', at: 300, text: 'Five minutes to destination.' },
  { id: 'qt-eta-quantum_eta_3m', slot: 'quantum_eta_3m', at: 180, text: 'Three minutes to destination.' },
  { id: 'qt-eta-quantum_eta_2m', slot: 'quantum_eta_2m', at: 120, text: 'Two minutes to destination.' },
  { id: 'qt-eta-quantum_eta_1m', slot: 'quantum_eta_1m', at: 60, text: 'One minute to destination.' },
  { id: 'qt-eta-quantum_eta_30s', slot: 'quantum_eta_30s', at: 30, text: 'Thirty seconds to destination.' },
  { id: 'qt-eta-quantum_eta_10s', slot: 'quantum_eta_10s', at: 10, text: 'Ten seconds to destination.' }
]

const TRAVEL_HOLD_MS = 700

export class QuantumEtaEngine {
  private fired = new Set<string>()
  private lastEta: number | null = null
  private sessionId = 0
  private inJump = false
  private traveling = false
  private leftTravelAt: number | null = null

  reset(): void {
    this.fired.clear()
    this.lastEta = null
    this.sessionId = 0
    this.inJump = false
    this.traveling = false
    this.leftTravelAt = null
  }

  evaluate(state: CopilotState, now = Date.now()): CalloutEvent[] {
    const qt = state.quantum
    const traveling = qt?.state === 'TRAVELING'
    const eta = qt?.etaSeconds ?? null
    const events: CalloutEvent[] = []

    if (traveling) {
      this.leftTravelAt = null
      if (!this.inJump) this.beginSession()
      if (!this.traveling) {
        this.traveling = true
        this.lastEta = eta
        if (eta !== null && eta > 300 && this.mark('quantum_eta_long')) {
          events.push({ id: 'qt-eta-quantum_eta_long', text: 'Long quantum transit. Settling in.', critical: false })
        }
      }
      if (eta !== null) {
        for (const milestone of MILESTONES) {
          const crossed = (this.lastEta === null || this.lastEta > milestone.at) && eta <= milestone.at
          if (crossed && this.mark(milestone.slot)) {
            events.push({ id: milestone.id, text: milestone.text, critical: milestone.at <= 10 })
          }
        }
        this.lastEta = eta
      }
      return events
    }

    if (this.traveling) {
      if (this.leftTravelAt === null) this.leftTravelAt = now
      const held = now - this.leftTravelAt >= TRAVEL_HOLD_MS
      const arrivedNow = qt?.state === 'COOLDOWN' || (this.lastEta !== null && this.lastEta <= 8)
      if (!held && !arrivedNow) return events
      const arrived = arrivedNow || qt?.state === 'COOLDOWN'
      const interdicted = !arrived && (this.lastEta === null || this.lastEta > 12)
      if (arrived && this.mark('quantum_arrived')) {
        events.push({ id: 'qt-arrive', text: 'Quantum arrival.', critical: false })
      } else if (interdicted && this.mark('quantum_interdicted')) {
        events.push({ id: 'qt-interdicted', text: 'Quantum travel interrupted.', critical: true })
      }
      this.traveling = false
      this.inJump = false
      this.lastEta = null
      this.leftTravelAt = null
    }

    return events
  }

  private beginSession(): void {
    this.sessionId += 1
    this.inJump = true
    this.fired.clear()
  }

  private mark(slot: string): boolean {
    const key = `${this.sessionId}:${slot}`
    if (this.fired.has(key)) return false
    this.fired.add(key)
    return true
  }
}
