import { describe, expect, it } from 'vitest'
import { CalloutEngine } from '../src/shared/copilot/callouts'
import { speakQuery } from '../src/shared/copilot/commands'
import { DEFAULT_LAYOUTS, MODULE_CATALOG, ensureTrackerModules } from '../src/shared/layouts'
import { emptyState, normalizeFrame } from '../src/shared/telemetry/normalize'
import { SimulatorEngine } from '../src/shared/simulator/engine'

describe('CrimeStat and contract telemetry', () => {
  it('reads CrimeStat, jurisdiction, and tracked contract fields from a 5.0 frame', () => {
    const state = normalizeFrame({
      game: { state: 'GAME_STATE_IN_GAME' },
      actor: {
        state: {
          locomotion: 'ACTOR_LOCOMOTION_STATE_ON_FOOT',
          crimeStat: 3,
          location: {
            hierarchy: [{ id: 'stanton', displayName: 'Stanton' }],
            jurisdiction: { id: 'uee', displayName: 'UEE' }
          },
          trackedContract: {
            revision: 4,
            details: {
              contractId: 'box-run',
              title: 'Small Haul',
              giverName: 'Covalex',
              currentObjective: { text: 'Deliver 2/4 boxes to Area18' },
              objectivesCompleted: 1,
              objectivesTotal: 2,
              endsAtUnixMs: 1_800_000_000_000
            }
          }
        }
      }
    })
    expect(state.vitals?.crimeStat).toBe(3)
    expect(state.vitals?.jurisdiction).toBe('UEE')
    expect(state.contract?.title).toBe('Small Haul')
    expect(state.contract?.objective).toBe('Deliver 2/4 boxes to Area18')
    expect(state.contract?.objectivesTotal).toBe(2)
  })

  it('treats a missing CrimeStat on an actor frame as clean, not unknown', () => {
    const state = normalizeFrame({
      game: { state: 'GAME_STATE_IN_GAME' },
      actor: { state: { locomotion: 'ACTOR_LOCOMOTION_STATE_ON_FOOT' } }
    })
    expect(state.vitals?.crimeStat).toBe(0)
    expect(state.contract?.tracked).toBe(false)
  })

  it('keeps the last contract details when a later frame only sends the revision', () => {
    const first = normalizeFrame({
      game: { state: 'GAME_STATE_IN_GAME' },
      actor: {
        state: {
          trackedContract: {
            revision: 1,
            details: { title: 'Courier', currentObjective: { text: 'Pick up the package' } }
          }
        }
      }
    })
    const next = normalizeFrame(
      {
        game: { state: 'GAME_STATE_IN_GAME' },
        actor: { state: { trackedContract: { revision: 1 } } }
      },
      first
    )
    expect(next.contract?.title).toBe('Courier')
    expect(next.contract?.objective).toBe('Pick up the package')
  })

  it('puts sample contract telemetry on the simulator stream', () => {
    const sim = new SimulatorEngine()
    const state = normalizeFrame(sim.tick())
    expect(state.contract?.tracked).toBe(true)
    expect(state.contract?.title).toContain('Cargo')
  })

  it('calls out CrimeStat increases and clears', () => {
    const engine = new CalloutEngine()
    const clean = emptyState()
    clean.vitals = {
      health: { current: 100, max: 100, ratio: 1 },
      oxygen: { current: 1, max: 1, ratio: 1 },
      hunger: { current: 100, max: 100, ratio: 1 },
      thirst: { current: 100, max: 100, ratio: 1 },
      bodyTemp: { current: 37, max: 42, ratio: 37 / 42 },
      heartRate: 70,
      gravity: 1,
      radiation: 0,
      externalTemp: 21,
      breathable: true,
      uec: 1,
      crimeStat: 0,
      location: 'Orison',
      locationHierarchy: ['Stanton', 'Crusader', 'Orison'],
      jurisdiction: 'Stanton',
      locomotion: 'ON_FOOT',
      operatorMode: null,
      playerName: 'Graves'
    }
    engine.evaluate(clean, 1000)
    const wanted = { ...clean, vitals: { ...clean.vitals, crimeStat: 2 } }
    expect(engine.evaluate(wanted, 2000).map((event) => event.id)).toContain('cs-up')
    const cleared = { ...clean, vitals: { ...clean.vitals, crimeStat: 0 } }
    expect(engine.evaluate(cleared, 12000).map((event) => event.id)).toContain('cs-clear')
  })

  it('speaks CrimeStat with jurisdiction', () => {
    const state = emptyState()
    state.vitals = {
      health: { current: 100, max: 100, ratio: 1 },
      oxygen: { current: 1, max: 1, ratio: 1 },
      hunger: { current: 100, max: 100, ratio: 1 },
      thirst: { current: 100, max: 100, ratio: 1 },
      bodyTemp: { current: 37, max: 42, ratio: 1 },
      heartRate: 70,
      gravity: 1,
      radiation: 0,
      externalTemp: 21,
      breathable: true,
      uec: 1,
      crimeStat: 4,
      location: 'Orison',
      locationHierarchy: ['Stanton', 'Crusader', 'Orison'],
      jurisdiction: 'Stanton',
      locomotion: 'ON_FOOT',
      operatorMode: null,
      playerName: 'Graves'
    }
    expect(speakQuery('crimestat', state)).toContain('CrimeStat 4')
    expect(speakQuery('crimestat', state)).toContain('Stanton')
  })

  it('adds tracker modules to older saved layouts', () => {
    const old = {
      ...DEFAULT_LAYOUTS,
      layouts: {
        ...DEFAULT_LAYOUTS.layouts,
        pilot: DEFAULT_LAYOUTS.layouts.pilot.filter((item) => item.i !== 'crimestat' && item.i !== 'contract' && item.i !== 'itinerary' && item.i !== 'power')
      }
    }
    const next = ensureTrackerModules(old)
    expect(next.layouts.pilot.some((item) => item.i === 'crimestat')).toBe(true)
    expect(next.layouts.pilot.some((item) => item.i === 'itinerary')).toBe(true)
    expect(next.layouts.pilot.some((item) => item.i === 'power')).toBe(true)
    const power = next.layouts.pilot.find((item) => item.i === 'power')
    expect(power?.y).toBeLessThan(20)
    expect(MODULE_CATALOG.some((mod) => mod.id === 'contract')).toBe(true)
  })
})
