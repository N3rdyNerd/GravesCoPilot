import { describe, expect, it } from 'vitest'
import { normalizeFrame } from '../src/shared/telemetry/normalize'
import { SimulatorEngine } from '../src/shared/simulator/engine'

describe('telemetry normalizer', () => {
  it('detects pilot context from a vehicle frame and crew role', () => {
    const state = normalizeFrame({
      header: { sequence: 12 },
      game: { state: 'GAME_STATE_IN_GAME' },
      vehicle: {
        state: {
          name: 'Freelancer',
          className: 'MISC_Freelancer',
          health: 0.8,
          lightsEnabled: true,
          shields: { level: 0.7, faces: [0.9, 0.6, 0.7, 0.5] },
          flight: {
            state: { isLanded: false, gear: 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_RETRACTED' },
            instruments: { speed: 210, hydrogenFuel: 0.4, quantumFuel: 0.8, altitude: 1200 }
          },
          masterMode: { mode: 'VEHICLE_MASTER_MODE_SCM', spooled: true }
        }
      },
      actor: {
        vitals: { health: { current: 100, max: 100 }, oxygen: { current: 1, max: 1 } },
        state: { locomotion: 'ACTOR_LOCOMOTION_STATE_SEATED', crewRole: 'ACTOR_CREW_ROLE_PILOT', crimeStat: 0 }
      }
    })

    expect(state.context).toBe('pilot')
    expect(state.vehicle?.name).toBe('Freelancer')
    expect(state.shields?.faces).toEqual([0.9, 0.6, 0.7, 0.5])
    expect(state.fuel?.hydrogen).toBe(0.4)
    expect(state.flight?.masterMode).toBe('SCM')
    expect(state.flight?.gear).toBe('RETRACTED')
  })

  it('detects turret and on-foot contexts without per-ship setup', () => {
    const turret = normalizeFrame({
      game: { state: 'GAME_STATE_IN_GAME' },
      turret: { lightAmplification: false },
      actor: { state: { crewRole: 'ACTOR_CREW_ROLE_GUNNER', locomotion: 'ACTOR_LOCOMOTION_STATE_SEATED' } }
    })
    const foot = normalizeFrame({
      game: { state: 'GAME_STATE_IN_GAME' },
      actor: { state: { locomotion: 'ACTOR_LOCOMOTION_STATE_ON_FOOT', crimeStat: 2 }, vitals: { health: { current: 90, max: 100 } } }
    })
    expect(turret.context).toBe('turret')
    expect(foot.context).toBe('on-foot')
    expect(foot.vitals?.crimeStat).toBe(2)
  })

  it('treats space altitude sentinels as missing rather than a height', () => {
    const state = normalizeFrame({
      game: { state: 'GAME_STATE_IN_GAME' },
      vehicle: {
        state: {
          flight: { instruments: { altitude: 3.4e38, speed: 600 } }
        }
      },
      actor: { state: { crewRole: 'ACTOR_CREW_ROLE_PILOT' } }
    })
    expect(state.flight?.altitude).toBeNull()
    expect(state.flight?.speed).toBe(600)
  })

  it('normalizes a simulator tick into the same ship-agnostic store', () => {
    const sim = new SimulatorEngine()
    const state = normalizeFrame(sim.tick())
    expect(state.context).toBe('pilot')
    expect(state.shields?.faces.length).toBe(4)
    expect(state.debug?.fps).toBeGreaterThan(0)
    expect(state.vitals?.location).toBe('Orison')
  })
})
