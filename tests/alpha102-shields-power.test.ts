import { describe, expect, it } from 'vitest'
import { CalloutEngine } from '../src/shared/copilot/callouts'
import { DEFAULT_REFLEX, ReflexEngine } from '../src/shared/reflex'
import { emptyState } from '../src/shared/telemetry/normalize'
import { resolvePowerAction } from '../src/shared/power-actions'
import { powerReadout } from '../src/shared/power-readout'
import type { CopilotState, TriggerableAction } from '../src/shared/types'

function ship(patch: Partial<CopilotState> = {}): CopilotState {
  return {
    ...emptyState(),
    context: 'pilot',
    shields: { level: 0, faces: [0, 0, 0, 0], hitFace: null },
    flight: { masterMode: 'SCM' } as CopilotState['flight'],
    quantum: { state: 'IDLE', spoolRatio: 0, calibrationRatio: 0, etaSeconds: null, destination: null, remainingDistanceM: null },
    ...patch
  }
}

describe('alpha.10.2 NAV shield false alarms', () => {
  it('does not call shields down or low while master mode is NAV', () => {
    const engine = new CalloutEngine()
    const events = engine.evaluate(ship({ flight: { masterMode: 'NAVIGATION' } as CopilotState['flight'] }), 1_000)
    expect(events.map((event) => event.id)).not.toContain('shield-down')
    expect(events.map((event) => event.id)).not.toContain('shield-50')
  })

  it('does not fire the shields-low reflex in NAV or during quantum travel', () => {
    const reflex = new ReflexEngine()
    const settings = { ...DEFAULT_REFLEX, mode: 'auto' as const }
    const nav = reflex.evaluate(ship({ flight: { masterMode: 'NAVIGATION' } as CopilotState['flight'] }), settings, 1_000)
    const jump = reflex.evaluate(
      ship({
        flight: { masterMode: 'SCM' } as CopilotState['flight'],
        quantum: { state: 'TRAVELING', spoolRatio: 1, calibrationRatio: 1, etaSeconds: 40, destination: 'Hurston', remainingDistanceM: null }
      }),
      settings,
      2_000
    )
    expect(nav.map((fire) => fire.id)).not.toContain('shieldsLow')
    expect(jump.map((fire) => fire.id)).not.toContain('shieldsLow')
  })

  it('keeps shield alerts quiet for five seconds after returning to SCM', () => {
    const engine = new CalloutEngine()
    engine.evaluate(ship({ flight: { masterMode: 'NAVIGATION' } as CopilotState['flight'] }), 1_000)
    const early = engine.evaluate(ship({ flight: { masterMode: 'SCM' } as CopilotState['flight'] }), 3_000)
    const later = engine.evaluate(ship({ flight: { masterMode: 'SCM' } as CopilotState['flight'], shields: { level: 0.2, faces: [0.2, 0.2, 0.2, 0.2], hitFace: null } }), 7_500)
    expect(early.map((event) => event.id)).not.toContain('shield-down')
    expect(later.map((event) => event.id)).toContain('shield-25')
  })
})

describe('alpha.10.2 power actions and honest readout', () => {
  it('resolves current engineering assignment actions and older capacitor names', () => {
    const actions: TriggerableAction[] = [
      { actionName: 'v_engineering_assignment_shields_max', category: 'spaceship_power', holdable: false },
      { actionName: 'v_engineering_assignment_reset', category: 'spaceship_power', holdable: false },
      { actionName: 'v_capacitor_assignment_weapon_max', category: 'spaceship_power', holdable: false }
    ]
    expect(resolvePowerAction({ kind: 'max', system: 'shields' }, actions)).toBe('v_engineering_assignment_shields_max')
    expect(resolvePowerAction({ kind: 'balance' }, actions)).toBe('v_engineering_assignment_reset')
    expect(resolvePowerAction({ kind: 'max', system: 'weapons' }, actions)).toBe('v_capacitor_assignment_weapon_max')
    expect(resolvePowerAction({ kind: 'max', system: 'engines' }, actions)).toBeNull()
  })

  it('never presents a commanded allocation as live telemetry', () => {
    const pending = powerReadout({
      allocationLive: false,
      allocation: { weapons: 0, shields: 100, engines: 0 },
      pendingLabel: 'Max shields'
    })
    expect(pending.weapons).toBeNull()
    expect(pending.shields).toBeNull()
    expect(pending.status).toBe('Sent: Max shields (unconfirmed)')
    const live = powerReadout({
      allocationLive: true,
      allocation: { weapons: 20, shields: 60, engines: 20 },
      pendingLabel: 'Max shields'
    })
    expect(live.shields).toBe(60)
    expect(live.status).toBeNull()
  })
})
