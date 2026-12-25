import type { CalloutEvent, CopilotState } from './types'

export type ChatterLevel = 'off' | 'rare' | 'normal' | 'chatty'

const INTERVAL_MS: Record<Exclude<ChatterLevel, 'off'>, number> = {
  rare: 180_000,
  normal: 90_000,
  chatty: 40_000
}

export class ChatterEngine {
  private lastSpokenAt = Number.NEGATIVE_INFINITY
  private lastAlertAt = Number.NEGATIVE_INFINITY
  private lastCombat = false
  muted = false

  noteAlert(now = Date.now()): void {
    this.lastAlertAt = now
  }

  setMuted(muted: boolean): void {
    this.muted = muted
  }

  evaluate(
    state: CopilotState,
    level: ChatterLevel,
    options: { armed: boolean; now?: number }
  ): CalloutEvent | null {
    const now = options.now ?? Date.now()
    const combat = isCombat(state)
    const cleared = this.lastCombat && !combat
    this.lastCombat = combat

    if (level === 'off' || this.muted || options.armed) return null
    if (combat) return null
    if (now - this.lastAlertAt < 20_000) return null
    if (now - this.lastSpokenAt < INTERVAL_MS[level] && !cleared) return null

    const slot = cleared
      ? 'chatter_combat_clear'
      : state.quantum?.state === 'TRAVELING'
        ? 'chatter_quantum'
        : state.context === 'on-foot'
          ? 'chatter_on_foot'
          : 'chatter_cruise'

    this.lastSpokenAt = now
    return { id: `chatter-${slot}`, text: chatterText(slot), critical: false }
  }
}

function isCombat(state: CopilotState): boolean {
  const mode = state.flight?.masterMode
  return mode === 'SCM' || state.operatorMode === 'COMBAT' || state.vitals?.operatorMode === 'COMBAT'
}

function chatterText(slot: string): string {
  if (slot === 'chatter_quantum') return 'Quantum lane is quiet. I am here if you need me.'
  if (slot === 'chatter_on_foot') return 'On foot. I am watching your back.'
  if (slot === 'chatter_combat_clear') return 'Contact clear. Standing by.'
  return 'Cruise is steady. Say the word if you want a status check.'
}
