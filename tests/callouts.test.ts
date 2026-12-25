import { describe, expect, it } from 'vitest'
import { CalloutEngine } from '../src/shared/copilot/callouts'
import { emptyState } from '../src/shared/telemetry/normalize'
import type { CopilotState } from '../src/shared/types'

function ship(partial: Partial<CopilotState> & { shields?: CopilotState['shields']; fuel?: CopilotState['fuel'] }): CopilotState {
  return {
    ...emptyState(),
    context: 'pilot',
    shields: { level: 1, faces: [1, 1, 1, 1], hitFace: null },
    fuel: { hydrogen: 1, quantum: 1 },
    ...partial
  }
}

describe('callout threshold engine', () => {
  it('announces shield thresholds once and waits for hysteresis before repeating', () => {
    const engine = new CalloutEngine()
    const first = engine.evaluate(ship({ shields: { level: 0.49, faces: [0.49, 1, 1, 1], hitFace: 0 } }), 1000)
    expect(first.map((event) => event.id)).toContain('shield-50')

    const spam = engine.evaluate(ship({ shields: { level: 0.48, faces: [0.48, 1, 1, 1], hitFace: 0 } }), 1500)
    expect(spam.map((event) => event.id)).not.toContain('shield-50')

    engine.evaluate(ship({ shields: { level: 0.7, faces: [0.7, 1, 1, 1], hitFace: null } }), 2000)
    const again = engine.evaluate(ship({ shields: { level: 0.4, faces: [0.4, 1, 1, 1], hitFace: 0 } }), 12000)
    expect(again.map((event) => event.id)).toContain('shield-50')
  })

  it('respects cooldown even after the value recovers and falls again quickly', () => {
    const engine = new CalloutEngine()
    engine.evaluate(ship({ fuel: { hydrogen: 0.2, quantum: 1 } }), 1000)
    engine.evaluate(ship({ fuel: { hydrogen: 0.4, quantum: 1 } }), 2000)
    const soon = engine.evaluate(ship({ fuel: { hydrogen: 0.2, quantum: 1 } }), 3000)
    expect(soon.map((event) => event.id)).not.toContain('h-25')
  })

  it('keeps critical-only verbosity to critical events', () => {
    const engine = new CalloutEngine(undefined, 'critical')
    const events = engine.evaluate(
      ship({
        shields: { level: 0.2, faces: [0.2, 1, 1, 1], hitFace: 0 },
        fuel: { hydrogen: 0.2, quantum: 1 }
      }),
      1000
    )
    expect(events.every((event) => event.critical)).toBe(true)
    expect(events.map((event) => event.id)).toContain('shield-25')
    expect(events.map((event) => event.id)).not.toContain('h-25')
  })

  it('says nothing while muted', () => {
    const engine = new CalloutEngine(undefined, 'muted')
    expect(engine.evaluate(ship({ shields: { level: 0, faces: [0, 0, 0, 0], hitFace: 0 } }), 1000)).toEqual([])
  })
})
