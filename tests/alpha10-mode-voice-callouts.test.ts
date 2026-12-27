import { describe, expect, it } from 'vitest'
import { decideBridgeMode, deriveBridgeMode, normalizeMasterMode } from '../src/shared/bridge'
import { parseCommand } from '../src/shared/copilot/commands'
import { CalloutEngine, calloutCategory, filterCallouts } from '../src/shared/copilot/callouts'
import { defaultConfig } from '../src/shared/config'
import { emptyState, normalizeFrame } from '../src/shared/telemetry/normalize'
import { DEFAULT_CALLOUTS, DEFAULT_THRESHOLDS, type CopilotState } from '../src/shared/types'
import { SimulatorEngine } from '../src/shared/simulator/engine'

function ship(partial: Partial<CopilotState> = {}): CopilotState {
  return {
    ...emptyState(),
    context: 'pilot',
    locomotion: 'SEATED',
    operatorMode: 'FLIGHT',
    flight: {
      speed: 210,
      altitude: 1200,
      radarAltitude: 1200,
      verticalSpeed: 0,
      heading: 84,
      boostEngaged: false,
      boostReserves: 1,
      gCurrent: 1,
      gPeak: 1,
      landed: false,
      gear: 'RETRACTED',
      vtol: 'RETRACTED',
      lights: true,
      doorsOpen: 'CLOSED',
      doorsLocked: 'UNLOCKED',
      masterMode: 'SCM',
      masterModeRaw: 'SCM',
      masterModeSpooled: true
    },
    ...partial
  }
}

describe('alpha.10 master mode normalization and auto bridge', () => {
  it('normalizes realistic raw master mode values from the live stream', () => {
    expect(normalizeMasterMode('VEHICLE_MASTER_MODE_SCM')).toBe('SCM')
    expect(normalizeMasterMode('VEHICLE_MASTER_MODE_NAVIGATION')).toBe('NAVIGATION')
    expect(normalizeMasterMode('MASTER_MODE_SCM')).toBe('SCM')
    expect(normalizeMasterMode('MASTER_MODE_NAV')).toBe('NAVIGATION')
    expect(normalizeMasterMode('Nav')).toBe('NAVIGATION')
    expect(normalizeMasterMode('scm')).toBe('SCM')
    expect(normalizeMasterMode('SCM')).toBe('SCM')
    expect(normalizeMasterMode(2)).toBe('SCM')
    expect(normalizeMasterMode(1)).toBe('NAVIGATION')
    expect(normalizeMasterMode('2')).toBe('SCM')
    expect(normalizeMasterMode('STEALTH')).toBe('STEALTH')
    expect(normalizeMasterMode('VEHICLE_MASTER_MODE_UNSPECIFIED')).toBeNull()
  })

  it('reads nested, bare, and numeric master mode payloads', () => {
    const nested = normalizeFrame({
      game: { state: 'GAME_STATE_IN_GAME' },
      vehicle: { state: { masterMode: { mode: 'VEHICLE_MASTER_MODE_NAVIGATION', spooled: true } } },
      actor: { state: { locomotion: 'ACTOR_LOCOMOTION_STATE_SEATED', crewRole: 'ACTOR_CREW_ROLE_PILOT' } }
    })
    const bare = normalizeFrame({
      game: { state: 'GAME_STATE_IN_GAME' },
      vehicle: { state: { master_mode: 'MASTER_MODE_SCM' } },
      actor: { state: { locomotion: 'SEATED', crewRole: 'PILOT' } }
    })
    const numeric = normalizeFrame({
      game: { state: 'GAME_STATE_IN_GAME' },
      vehicle: { state: { masterMode: { mode: 1, spooled: false } } },
      actor: { state: { locomotion: 'SEATED', crewRole: 'PILOT' } }
    })
    expect(nested.flight?.masterMode).toBe('NAVIGATION')
    expect(bare.flight?.masterMode).toBe('SCM')
    expect(numeric.flight?.masterMode).toBe('NAVIGATION')
    expect(numeric.flight?.masterModeRaw).toBe('1')
  })

  it('follows NAV, SCM, quantum, landed idle, combat, and on-foot telemetry', () => {
    expect(deriveBridgeMode(ship({ flight: { ...ship().flight!, masterMode: 'NAVIGATION', landed: false } }))).toBe('nav')
    expect(deriveBridgeMode(ship({ flight: { ...ship().flight!, masterMode: 'SCM', landed: false } }))).toBe('scm-flight')
    expect(deriveBridgeMode(ship({ flight: { ...ship().flight!, masterMode: 'SCM', landed: true } }))).toBe('ship')
    expect(deriveBridgeMode(ship({ operatorMode: 'COMBAT', flight: { ...ship().flight!, masterMode: 'SCM', landed: false } }))).toBe('scm-combat')
    expect(deriveBridgeMode(ship({ quantum: { state: 'TRAVELING', spoolRatio: 1, calibrationRatio: 1, destination: 'Hurston', etaSeconds: 40, remainingDistanceM: 1000 } }))).toBe('nav')
    expect(deriveBridgeMode(ship({ quantum: { state: 'ALIGNING', spoolRatio: 0.4, calibrationRatio: 0.2, destination: 'Hurston', etaSeconds: null, remainingDistanceM: null } }))).toBe('nav')
    expect(deriveBridgeMode(ship({ context: 'on-foot', locomotion: 'ON_FOOT', operatorMode: null }))).toBe('on-foot')
    expect(deriveBridgeMode(ship({ context: 'on-foot', locomotion: 'ON_FOOT', operatorMode: 'COMBAT' }))).toBe('fps-combat')
    expect(deriveBridgeMode(ship({ operatorMode: 'MINING' }))).toBe('mining')
    expect(deriveBridgeMode(ship({ operatorMode: 'SALVAGE' }))).toBe('salvage')
  })

  it('logs the raw master mode, derived mode, and auto/manual source', () => {
    const decision = decideBridgeMode(ship({ flight: { ...ship().flight!, masterMode: 'SCM', masterModeRaw: 'VEHICLE_MASTER_MODE_SCM' } }), {
      autoSwitch: true,
      pinnedMode: 'nav'
    })
    expect(decision.mode).toBe('scm-flight')
    expect(decision.rawMasterMode).toBe('VEHICLE_MASTER_MODE_SCM')
    expect(decision.source).toBe('auto')
    expect(decision.logLine).toMatch(/VEHICLE_MASTER_MODE_SCM/)
    expect(decision.logLine).toMatch(/scm-flight/)
    expect(decision.logLine).toMatch(/auto/)

    const pinned = decideBridgeMode(ship(), { autoSwitch: false, pinnedMode: 'mining' })
    expect(pinned.mode).toBe('mining')
    expect(pinned.source).toBe('manual')
  })

  it('keeps simulator NAV and SCM ticks on the matching auto bridge', () => {
    const sim = new SimulatorEngine()
    sim.setControls({ masterMode: 'NAVIGATION', gearDown: false })
    sim['ship'].altitude = 800
    expect(deriveBridgeMode(normalizeFrame(sim.tick()))).toBe('nav')
    sim.setControls({ masterMode: 'SCM' })
    expect(deriveBridgeMode(normalizeFrame(sim.tick()))).toBe('scm-flight')
  })
})

describe('alpha.10 natural voice matching', () => {
  const takeoff = [
    'call for takeoff',
    'request takeoff',
    'request launch clearance',
    'takeoff',
    'launch',
    'Netty, can you call for takeoff please',
    'hey netty go ahead and request takeoff'
  ]
  const landing = ['call for landing', 'request landing', 'landing', 'please request landing clearance']

  it('maps takeoff and landing phrasings onto the ATC docking request', () => {
    for (const phrase of takeoff) {
      expect(parseCommand(phrase, 'Netty', phrase.toLowerCase().includes('netty'))).toMatchObject({
        kind: 'action',
        actionName: 'v_docking_request'
      })
    }
    for (const phrase of landing) {
      expect(parseCommand(phrase, 'Netty', false)).toMatchObject({
        kind: 'action',
        actionName: 'v_docking_request'
      })
    }
  })

  it('accepts natural gear, power, doors, lights, quantum, and shield phrasings', () => {
    expect(parseCommand('can you raise the landing gear', 'Netty', false)).toMatchObject({ actionName: 'v_toggle_landing_system', desired: 'off' })
    expect(parseCommand('please put the gear down', 'Netty', false)).toMatchObject({ actionName: 'v_toggle_landing_system', desired: 'on' })
    expect(parseCommand("let's start her up", 'Netty', false)).toMatchObject({ actionName: 'v_power_toggle', desired: 'on' })
    expect(parseCommand('I need you to power up', 'Netty', false)).toMatchObject({ actionName: 'v_power_toggle', desired: 'on' })
    expect(parseCommand('go ahead and open the doors', 'Netty', false)).toMatchObject({ actionName: 'v_toggle_all_doors', desired: 'on' })
    expect(parseCommand('turn the lights on', 'Netty', false)).toMatchObject({ actionName: 'v_lights', desired: 'on' })
    expect(parseCommand('spool the jump drive', 'Netty', false)).toMatchObject({ actionName: 'v_quantum_spool' })
    expect(parseCommand('punch it', 'Netty', false)).toMatchObject({ actionName: 'v_quantum_engage' })
    expect(parseCommand('give me shield status', 'Netty', false)).toMatchObject({ query: 'shields' })
    expect(parseCommand('how are the shields looking', 'Netty', false)).toMatchObject({ query: 'shields' })
  })

  it('tolerates a common Whisper takeoff mishear and ignores unrelated chatter', () => {
    expect(parseCommand('call for take of', 'Netty', false)).toMatchObject({ actionName: 'v_docking_request' })
    const chatter = parseCommand('the hangar looks busy today', 'Netty', false)
    expect(chatter?.kind).toBe('unknown')
  })

  it('offers a near-miss suggestion instead of firing a weak match', () => {
    const near = parseCommand('maybe the quantum thing', 'Netty', false)
    expect(near?.kind).toBe('unknown')
    expect(near?.suggestion).toBeTruthy()
  })
})

describe('alpha.10 callout filters and sustained G', () => {
  it('defaults every callout on, raises G warn to 10, and lengthens the G cooldown', () => {
    const config = defaultConfig()
    expect(config.thresholds.gWarn).toBe(10)
    expect(config.thresholds.gCooldownMs).toBe(45000)
    expect(config.thresholds.gSustainMs).toBe(1500)
    expect(config.callouts).toEqual(DEFAULT_CALLOUTS)
    expect(Object.values(config.callouts).every(Boolean)).toBe(true)
    expect(DEFAULT_THRESHOLDS.gWarn).toBe(10)
  })

  it('filters disabled callout categories and maps event ids', () => {
    expect(calloutCategory('g-high')).toBe('gLoad')
    expect(calloutCategory('shield-25')).toBe('shields')
    expect(calloutCategory('h-10')).toBe('hydrogen')
    expect(calloutCategory('qt-jump')).toBe('quantum')
    expect(calloutCategory('chatter-idle')).toBe('chatter')
    const kept = filterCallouts(
      [
        { id: 'g-high', text: 'High G load.', critical: true },
        { id: 'shield-50', text: 'Shields at fifty percent.', critical: false }
      ],
      { ...DEFAULT_CALLOUTS, gLoad: false }
    )
    expect(kept.map((event) => event.id)).toEqual(['shield-50'])
  })

  it('warns only after G stays above the threshold, and ignores a single spike', () => {
    const engine = new CalloutEngine({ ...DEFAULT_THRESHOLDS, gWarn: 10, gSustainMs: 1500, gCooldownMs: 45000 })
    const high = ship({ flight: { ...ship().flight!, gCurrent: 12 } })
    const low = ship({ flight: { ...ship().flight!, gCurrent: 1.2 } })

    expect(engine.evaluate(high, 1000).map((event) => event.id)).not.toContain('g-high')
    expect(engine.evaluate(high, 1800).map((event) => event.id)).not.toContain('g-high')
    expect(engine.evaluate(high, 2600).map((event) => event.id)).toContain('g-high')

    const spike = new CalloutEngine({ ...DEFAULT_THRESHOLDS, gWarn: 10, gSustainMs: 1500, gCooldownMs: 45000 })
    expect(spike.evaluate(high, 1000).map((event) => event.id)).not.toContain('g-high')
    expect(spike.evaluate(low, 1200).map((event) => event.id)).not.toContain('g-high')
    expect(spike.evaluate(high, 1400).map((event) => event.id)).not.toContain('g-high')
    expect(spike.evaluate(high, 3000).map((event) => event.id)).toContain('g-high')
  })

  it('honors the longer G-load cooldown after a sustained warning', () => {
    const engine = new CalloutEngine({ ...DEFAULT_THRESHOLDS, gWarn: 10, gSustainMs: 1500, gCooldownMs: 45000, cooldownMs: 8000 })
    const high = ship({ flight: { ...ship().flight!, gCurrent: 12 } })
    const low = ship({ flight: { ...ship().flight!, gCurrent: 1 } })
    engine.evaluate(high, 1000)
    engine.evaluate(high, 2600)
    engine.evaluate(low, 4000)
    engine.evaluate(high, 10000)
    const again = engine.evaluate(high, 11600)
    expect(again.map((event) => event.id)).not.toContain('g-high')
    engine.evaluate(low, 50000)
    engine.evaluate(high, 51000)
    const later = engine.evaluate(high, 52600)
    expect(later.map((event) => event.id)).toContain('g-high')
  })
})
