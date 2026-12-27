import { describe, expect, it } from 'vitest'
import { BRIDGE_MODES, BRIDGE_SLOTS } from '../src/shared/bridge'
import { parseCommand } from '../src/shared/copilot/commands'
import { defaultConfig } from '../src/shared/config'
import { whisperSessionOptions } from '../src/shared/whisper-runtime'

describe('alpha.9 curated bridge and voice polish', () => {
  it('defines all 9 bridge modes with the sculpted slot set', () => {
    expect(BRIDGE_MODES.map((mode) => mode.id)).toEqual([
      'ship',
      'nav',
      'scm-flight',
      'scm-combat',
      'mining',
      'salvage',
      'cargo',
      'on-foot',
      'fps-combat'
    ])
    for (const mode of BRIDGE_MODES) {
      expect(Object.keys(mode.slots).sort()).toEqual([...BRIDGE_SLOTS].sort())
      expect(mode.slots.topLeft && mode.slots.topCenter && mode.slots.topRight && mode.slots.bottom).toBeTruthy()
      expect(['left1', 'left2', 'left3', 'left4', 'right1', 'right2', 'right3', 'right4'].every((slot) => mode.slots[slot as keyof typeof mode.slots])).toBe(true)
    }
    expect(defaultConfig().layoutMode).toBe('curated')
  })

  it('switches the curated bridge from voice commands for every mode', () => {
    const cases = [
      ['Netty, nav mode', 'nav'],
      ['Netty, flight mode', 'scm-flight'],
      ['Netty, combat mode', 'scm-combat'],
      ['Netty, mining mode', 'mining'],
      ['Netty, salvage mode', 'salvage'],
      ['Netty, cargo mode', 'cargo'],
      ['Netty, on foot mode', 'on-foot'],
      ['Netty, FPS combat mode', 'fps-combat']
    ] as const
    for (const [phrase, mode] of cases) {
      expect(parseCommand(phrase, 'Netty', true)?.bridgeMode).toBe(mode)
    }
  })

  it('accepts conversational lead-ins before the wake word', () => {
    expect(parseCommand('Okay, neddy landing gear down.', 'Netty', true)?.label).toBe('Landing gear down')
    expect(parseCommand('Hey Netty, combat mode.', 'Netty', true)?.bridgeMode).toBe('scm-combat')
  })

  it('maps Whisper thread presets to 1, 2, and 4 ONNX threads', () => {
    expect(whisperSessionOptions(1).intraOpNumThreads).toBe(1)
    expect(whisperSessionOptions(2).intraOpNumThreads).toBe(2)
    expect(whisperSessionOptions(4).intraOpNumThreads).toBe(4)
    expect(defaultConfig().whisperThreads).toBe(2)
  })
})
