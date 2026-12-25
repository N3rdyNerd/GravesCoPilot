import { describe, expect, it } from 'vitest'
import { defaultConfig } from '../src/shared/config'
import { parseCommand } from '../src/shared/copilot/commands'
import { learnedCommandFor } from '../src/shared/learned-phrases'
import { DEFAULT_REFLEX, ReflexEngine } from '../src/shared/reflex'
import { resolveSpeechEngine } from '../src/shared/speech-engine'
import { emptyState } from '../src/shared/telemetry/normalize'
import type { CopilotState } from '../src/shared/types'

function shipState(patch: Partial<CopilotState> = {}): CopilotState {
  return {
    ...emptyState(),
    context: 'pilot',
    shields: { level: 1, faces: [1, 1, 1, 1], hitFace: null },
    vehicle: { name: 'Avenger', className: null, manufacturer: null, hull: 1 },
    quantum: { state: 'IDLE', spoolRatio: 0, calibrationRatio: 0, etaSeconds: null, destination: null, remainingDistanceM: null },
    annunciators: [],
    ...patch
  }
}

describe('alpha.8 reflex, teach, and speech engine', () => {
  it('fires missile lock in full auto conditions and respects cooldown', () => {
    const engine = new ReflexEngine()
    const settings = { ...DEFAULT_REFLEX, mode: 'auto' as const }
    const locked = shipState({
      annunciators: [{ id: 'misl', label: 'MISL', state: 'ANNUNCIATOR_STATE_MAJOR_FLASHING', severity: 'warning' }]
    })
    const first = engine.evaluate(locked, settings, 1_000)
    expect(first.map((fire) => fire.id)).toEqual(['missileLock'])
    expect(first[0]?.command.actionName).toBe('v_weapon_countermeasure_burst')
    expect(engine.evaluate(locked, settings, 2_000)).toEqual([])
    expect(engine.evaluate(locked, settings, 8_000).map((fire) => fire.id)).toEqual(['missileLock'])
  })

  it('arms confirm-to-fire commands for low shields', () => {
    const engine = new ReflexEngine()
    const settings = { ...DEFAULT_REFLEX, mode: 'confirm' as const }
    const fires = engine.evaluate(shipState({ shields: { level: 0.2, faces: [0.2, 0.2, 0.2, 0.2], hitFace: null } }), settings, 5_000)
    expect(fires[0]?.id).toBe('shieldsLow')
    expect(fires[0]?.command.power).toEqual({ kind: 'max', system: 'shields' })
  })

  it('detects quantum interdiction after travel drops with ETA remaining', () => {
    const engine = new ReflexEngine()
    const settings = { ...DEFAULT_REFLEX, mode: 'auto' as const }
    engine.evaluate(shipState({ quantum: { state: 'TRAVELING', spoolRatio: 1, calibrationRatio: 1, etaSeconds: 40, destination: 'Hurston', remainingDistanceM: null } }), settings, 1_000)
    const fires = engine.evaluate(shipState({ quantum: { state: 'IDLE', spoolRatio: 0, calibrationRatio: 0, etaSeconds: null, destination: null, remainingDistanceM: null } }), settings, 2_000)
    expect(fires.map((fire) => fire.id)).toContain('quantumInterdict')
  })

  it('checks learned phrases before the normal parser', () => {
    const learned = [{ id: '1', heard: 'at eight shields', command: 'shield status' }]
    expect(learnedCommandFor('at eight shields', 'Netty', learned)).toBe('shield status')
    const parsed = parseCommand('at eight shields', 'Netty', true, { learnedPhrases: learned })
    expect(parsed?.kind).toBe('query')
    expect(parsed?.query).toBe('shields')
  })

  it('falls back to Windows speech until Whisper is ready', () => {
    expect(resolveSpeechEngine('whisper', false)).toBe('windows')
    expect(resolveSpeechEngine('whisper', true)).toBe('whisper')
    expect(resolveSpeechEngine('windows', true)).toBe('windows')
    expect(defaultConfig().speechEngine).toBe('whisper')
    expect(defaultConfig().reflex.mode).toBe('off')
  })
})
