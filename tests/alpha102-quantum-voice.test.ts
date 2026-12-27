import { describe, expect, it } from 'vitest'
import { CalloutEngine } from '../src/shared/copilot/callouts'
import { parseCommand } from '../src/shared/copilot/commands'
import { emptyState } from '../src/shared/telemetry/normalize'
import { QuantumEtaEngine } from '../src/shared/quantum-eta'
import { CalloutDeduper } from '../src/shared/callout-dedupe'
import { matchWakePrefix } from '../src/shared/wake-aliases'
import { isWhisperHallucination, shouldSkipQuietClip } from '../src/shared/whisper-hallucination'
import { ignoredWakeHint, utteranceRequiresWake } from '../src/shared/voice-intent'
import { formatCockpitFeed } from '../src/shared/cockpit-feed'
import { defaultConfig } from '../src/shared/config'
import type { CopilotState } from '../src/shared/types'

function quantumState(partial: Partial<NonNullable<CopilotState['quantum']>>): CopilotState {
  return {
    ...emptyState(),
    quantum: {
      state: 'IDLE',
      spoolRatio: 0,
      calibrationRatio: 0,
      destination: 'Hurston',
      etaSeconds: null,
      remainingDistanceM: null,
      ...partial
    }
  }
}

function collectJump(frames: CopilotState[], start = 1_000): string[] {
  const callouts = new CalloutEngine()
  const eta = new QuantumEtaEngine()
  const dedupe = new CalloutDeduper(30_000)
  const spoken: string[] = []
  frames.forEach((state, index) => {
    const now = start + index * 50
    const events = dedupe.filter([...callouts.evaluate(state, now), ...eta.evaluate(state, now)], now)
    for (const event of events) spoken.push(event.id)
  })
  return spoken
}

describe('alpha.10.2 quantum callouts fire once per jump', () => {
  it('announces each quantum stage once across a 20fps jump with state flapping', () => {
    const frames: CopilotState[] = []
    for (let i = 0; i < 20; i += 1) {
      frames.push(quantumState({ state: 'ALIGNING', spoolRatio: 1, calibrationRatio: 1 }))
    }
    for (let i = 0; i < 80; i += 1) {
      const flap = i > 10 && i % 12 === 0
      frames.push(
        quantumState({
          state: flap ? 'ALIGNING' : 'TRAVELING',
          spoolRatio: 1,
          calibrationRatio: 1,
          etaSeconds: 420 - i,
          remainingDistanceM: (420 - i) * 800
        })
      )
    }
    frames.push(quantumState({ state: 'COOLDOWN', spoolRatio: 0, calibrationRatio: 0, etaSeconds: 0 }))
    for (let i = 0; i < 10; i += 1) frames.push(quantumState({ state: 'IDLE' }))

    const spoken = collectJump(frames)
    const count = (id: string) => spoken.filter((entry) => entry === id).length
    expect(count('qt-spooled')).toBe(1)
    expect(count('qt-jump')).toBe(1)
    expect(count('qt-eta-quantum_eta_long')).toBe(1)
    expect(count('qt-arrive')).toBe(1)
    expect(count('qt-interdicted')).toBe(0)
  })

  it('fires interdiction once even if travel flickers', () => {
    const frames: CopilotState[] = []
    for (let i = 0; i < 30; i += 1) {
      frames.push(quantumState({ state: 'TRAVELING', spoolRatio: 1, calibrationRatio: 1, etaSeconds: 180 }))
    }
    frames.push(quantumState({ state: 'IDLE', etaSeconds: 160 }))
    frames.push(quantumState({ state: 'TRAVELING', spoolRatio: 1, calibrationRatio: 1, etaSeconds: 158 }))
    for (let i = 0; i < 20; i += 1) frames.push(quantumState({ state: 'IDLE', etaSeconds: 150 }))

    const spoken = collectJump(frames)
    expect(spoken.filter((id) => id === 'qt-interdicted')).toHaveLength(1)
    expect(spoken.filter((id) => id === 'qt-jump')).toHaveLength(1)
  })

  it('does not repeat the same callout id or line inside the cooldown', () => {
    const dedupe = new CalloutDeduper(30_000)
    const first = dedupe.filter([{ id: 'qt-jump', text: 'Quantum jump started.', critical: false }], 1_000)
    const again = dedupe.filter([{ id: 'qt-jump', text: 'Quantum jump started.', critical: false }], 4_000)
    const sameLine = dedupe.filter([{ id: 'other', text: 'Quantum jump started.', critical: false }], 5_000)
    expect(first).toHaveLength(1)
    expect(again).toHaveLength(0)
    expect(sameLine).toHaveLength(0)
  })

  it('keeps dropped duplicate callouts off the cockpit feed', () => {
    expect(formatCockpitFeed({ at: 1, kind: 'parser', message: 'dropped duplicate callout qt-eta-quantum_eta_long' })).toBeNull()
  })
})

describe('alpha.10.2 whisper wake word and quiet clips', () => {
  it('drops known Whisper hallucinations on short or low-peak audio', () => {
    expect(isWhisperHallucination('you', { peak: 0.03, seconds: 2 })).toBe(true)
    expect(isWhisperHallucination('Thank you.', { peak: 0.04, seconds: 1.4 })).toBe(true)
    expect(isWhisperHallucination("You're welcome", { peak: 0.05, seconds: 1.2 })).toBe(true)
    expect(isWhisperHallucination('Thanks for watching', { peak: 0.04, seconds: 1.8 })).toBe(true)
    expect(isWhisperHallucination('Oh', { peak: 0.03, seconds: 0.8 })).toBe(true)
    expect(isWhisperHallucination('...', { peak: 0.02, seconds: 1 })).toBe(true)
    expect(isWhisperHallucination('Netty landing gear down', { peak: 0.22, seconds: 1.6 })).toBe(false)
    expect(shouldSkipQuietClip({ peak: 0.02, rms: 0.004 })).toBe(true)
    expect(shouldSkipQuietClip({ peak: 0.22, rms: 0.05 })).toBe(false)
  })

  it('matches Netty and common Whisper mishears in the first few words', () => {
    for (const heard of ['Nettie gear down', 'Neddy gear down', 'Natty gear down', 'Nedi gear down', 'Netti gear down', 'Nanny gear down', 'Petty gear down', 'Betty gear down', 'Getty gear down', 'Natalie gear down', 'net he gear down', 'hey net gear down']) {
      expect(matchWakePrefix(heard, 'Netty').matched).toBe(true)
      expect(parseCommand(heard, 'Netty', true)?.label).toBe('Landing gear down')
    }
  })

  it('treats PTT speech as a command without a wake word', () => {
    const config = defaultConfig()
    expect(utteranceRequiresWake('ptt', config)).toBe(false)
    expect(utteranceRequiresWake('speech', config)).toBe(true)
    expect(parseCommand('landing gear down', 'Netty', utteranceRequiresWake('ptt', config))?.label).toBe('Landing gear down')
  })

  it('keeps wake-word-free command mode off by default and hints when a command is heard alone', () => {
    const config = defaultConfig()
    expect(config.commandWithoutWake).toBe(false)
    expect(utteranceRequiresWake('speech', { ...config, commandWithoutWake: true })).toBe(false)
    expect(ignoredWakeHint('gear down', 'Netty')).toBe('Heard a command ("gear down") but no wake word. Start with "Netty" or hold PTT.')
    expect(ignoredWakeHint('you', 'Netty')).toBeNull()
  })
})
