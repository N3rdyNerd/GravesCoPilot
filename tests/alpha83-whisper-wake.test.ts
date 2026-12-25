import { describe, expect, it } from 'vitest'
import { parseCommand } from '../src/shared/copilot/commands'
import { matchWakePrefix, NETTY_WAKE_ALIASES } from '../src/shared/wake-aliases'
import { whisperSessionOptions, whisperThreadCount } from '../src/shared/whisper-runtime'

describe('alpha.8.3 Whisper worker and Nettie wake aliases', () => {
  it('caps ONNX Runtime threads for the Whisper worker', () => {
    expect(whisperThreadCount(32)).toBe(4)
    expect(whisperThreadCount(4)).toBe(2)
    expect(whisperSessionOptions(32)).toEqual({
      intraOpNumThreads: 4,
      interOpNumThreads: 1,
      executionMode: 'sequential'
    })
  })

  it('accepts Nettie spellings and strips punctuation after the wake word', () => {
    expect(NETTY_WAKE_ALIASES).toEqual(expect.arrayContaining(['nettie', 'netti', 'neti', 'neddy', 'neddie']))
    expect(matchWakePrefix('Nettie, combat mode.', 'Netty')).toMatchObject({ matched: true, rest: 'combat mode' })
    const gear = parseCommand('Nettie Landing Gear Down.', 'Netty', true)
    expect(gear?.label).toBe('Landing gear down')
    const combat = parseCommand('Nettie, combat mode.', 'Netty', true)
    expect(combat?.label).toBe('Master mode SCM')
  })
})
