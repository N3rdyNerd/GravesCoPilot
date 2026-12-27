import { describe, expect, it } from 'vitest'
import { GROUND_SWITCHBOARDS, SHIP_SWITCHBOARDS, isGroundBridge, switchboardFor } from '../src/shared/bridge'
import { bumpRun, parseRun } from '../src/shared/run-tracker'

const SHIP_LEAKS = ['GEAR', 'VTOL', 'DECOY', 'NOISE', 'DOCKING', 'COUPLED']

describe('alpha.9.3 helmet visor and ship switchboards', () => {
  it('uses a ground visor for On-Foot and FPS Combat only', () => {
    expect(isGroundBridge('on-foot')).toBe(true)
    expect(isGroundBridge('fps-combat')).toBe(true)
    expect(isGroundBridge('nav')).toBe(false)
  })

  it('keeps ship switchboards to two compact rows and off the ground modes', () => {
    for (const [mode, buttons] of Object.entries(SHIP_SWITCHBOARDS)) {
      expect(buttons.length).toBeGreaterThanOrEqual(6)
      expect(buttons.length).toBeLessThanOrEqual(8)
      expect(switchboardFor(mode as keyof typeof SHIP_SWITCHBOARDS)).toEqual(buttons)
    }
    for (const buttons of Object.values(GROUND_SWITCHBOARDS)) {
      expect(buttons.some((button) => SHIP_LEAKS.includes(button.label))).toBe(false)
      expect(buttons.map((button) => button.label)).toContain('MEDPEN')
    }
  })

  it('increments and restores a persisted run tracker', () => {
    const next = bumpRun(parseRun(null), 'scu', 3)
    expect(next.scu).toBe(3)
    expect(parseRun(JSON.stringify(next)).scu).toBe(3)
    expect(bumpRun(next, 'scu', -9).scu).toBe(0)
  })
})
