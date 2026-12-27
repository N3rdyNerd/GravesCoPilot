import type { CopilotState } from './types'

export const SHIELD_GRACE_MS = 5000

export function shieldsExpectedDown(state: CopilotState): boolean {
  const mode = state.flight?.masterMode
  if (mode === 'NAVIGATION' || mode === 'NAV') return true
  const quantum = state.quantum
  if (!quantum) return false
  if (quantum.state === 'TRAVELING' || quantum.state === 'ALIGNING' || quantum.state === 'SPOOLING') return true
  if ((quantum.spoolRatio ?? 0) >= 0.05 && quantum.state !== 'COOLDOWN' && quantum.state !== 'IDLE') return true
  return false
}

export class ShieldAlertGate {
  private quietUntil = 0

  allow(state: CopilotState, now: number): boolean {
    if (shieldsExpectedDown(state)) {
      this.quietUntil = now + SHIELD_GRACE_MS
      return false
    }
    return now >= this.quietUntil
  }
}
