import { describe, expect, it } from 'vitest'
import { VoiceChannel, voicePriorityFor } from '../src/shared/audio-channel'
import { CommandDedupe } from '../src/shared/command-dedupe'
import { parseCommand, stripKeyphrase } from '../src/shared/copilot/commands'
import { SpeechSessionGuard, shouldAcceptSpeechEvent, speechConfigKey } from '../src/shared/speech-session'
import { matchWakePrefix, wakeAliases } from '../src/shared/wake-aliases'
import { DEFAULT_LAYOUTS, ensureTrackerModules } from '../src/shared/layouts'

describe('single-instance speech recognizer guard', () => {
  it('treats a new session as current and ignores the previous generation', () => {
    const guard = new SpeechSessionGuard()
    const first = guard.begin(speechConfigKey('Netty', false))
    const second = guard.begin(speechConfigKey('Netty', true))
    expect(guard.isCurrent(first)).toBe(false)
    expect(guard.isCurrent(second)).toBe(true)
    expect(shouldAcceptSpeechEvent(first, second)).toBe(false)
    expect(shouldAcceptSpeechEvent(second, second)).toBe(true)
  })

  it('reuses a healthy recognizer when the wake phrase and armed state are unchanged', () => {
    const guard = new SpeechSessionGuard()
    const key = speechConfigKey('Netty', false)
    guard.begin(key)
    expect(guard.shouldReuse(key, true)).toBe(true)
    expect(guard.shouldReuse(speechConfigKey('Netty', true), true)).toBe(false)
    expect(guard.shouldReuse(key, false)).toBe(false)
  })
})

describe('single-channel audio and command dedupe', () => {
  it('drops low-priority chatter while a line is already playing', async () => {
    const channel = new VoiceChannel()
    let release: (() => void) | undefined
    const first = channel.run('interrupt', async (signal) => {
      await new Promise<void>((resolve) => {
        release = resolve
        signal.setStop(resolve)
      })
    })
    await Promise.resolve()
    expect(channel.isPlaying()).toBe(true)
    await expect(channel.run('drop', async () => undefined)).resolves.toBe('dropped')
    release?.()
    await expect(first).resolves.toBe('played')
    expect(voicePriorityFor('chatter_cruise')).toBe('drop')
    expect(voicePriorityFor('gear_down')).toBe('interrupt')
  })

  it('interrupts the current clip when a new command or alert arrives', async () => {
    const channel = new VoiceChannel()
    let stopped = false
    const first = channel.run('interrupt', async (signal) => {
      await new Promise<void>((resolve) => {
        signal.setStop(() => {
          stopped = true
          resolve()
        })
      })
    })
    await Promise.resolve()
    const second = channel.run('interrupt', async () => undefined)
    await expect(first).resolves.toBe('dropped')
    await expect(second).resolves.toBe('played')
    expect(stopped).toBe(true)
  })

  it('ignores the same utterance inside 1500 ms', () => {
    const dedupe = new CommandDedupe()
    expect(dedupe.accept('Netty, landing gear down', 1000)).toBe(true)
    expect(dedupe.accept('Netty landing gear down', 1800)).toBe(false)
    expect(dedupe.accept('Netty, landing gear down', 2600)).toBe(true)
  })
})

describe('Netty core layout bay', () => {
  it('places the orb in a dedicated bay on every default context', () => {
    for (const context of ['pilot', 'turret', 'on-foot', 'menu'] as const) {
      const layout = DEFAULT_LAYOUTS.layouts[context]
      const bay = layout.find((item) => item.i === 'netty-orb')
      expect(bay).toBeTruthy()
      for (const item of layout) {
        if (item.i === 'netty-orb' || !bay) continue
        const overlap = item.x < bay.x + bay.w && item.x + item.w > bay.x && item.y < bay.y + bay.h && item.y + item.h > bay.y
        expect(overlap).toBe(false)
      }
    }
  })

  it('migrates an alpha.7 layout that is missing the netty-orb slot', () => {
    const legacy = {
      ...DEFAULT_LAYOUTS,
      layouts: {
        ...DEFAULT_LAYOUTS.layouts,
        pilot: [
          { i: 'shields', x: 0, y: 0, w: 3, h: 8 },
          { i: 'hull', x: 3, y: 0, w: 3, h: 8 },
          { i: 'fuel', x: 6, y: 0, w: 3, h: 8 },
          { i: 'flight', x: 9, y: 0, w: 3, h: 9 },
          { i: 'quantum', x: 0, y: 8, w: 4, h: 7 },
          { i: 'weapons', x: 4, y: 8, w: 4, h: 7 },
          { i: 'power', x: 8, y: 8, w: 4, h: 10 }
        ]
      }
    }
    const next = ensureTrackerModules(legacy)
    expect(next.layouts.pilot).toEqual(DEFAULT_LAYOUTS.layouts.pilot)
    const bay = next.layouts.pilot.find((item) => item.i === 'netty-orb')
    expect(bay).toBeTruthy()
    for (const item of next.layouts.pilot) {
      if (item.i === 'netty-orb' || !bay) continue
      const overlap = item.x < bay.x + bay.w && item.x + item.w > bay.x && item.y < bay.y + bay.h && item.y + item.h > bay.y
      expect(overlap).toBe(false)
    }
  })
})

describe('Netty phonetic wake matching', () => {
  it('treats Windows mishearings of Netty as the wake word', () => {
    expect(wakeAliases('Netty')).toContain('at eight')
    expect(matchWakePrefix('at eight landing gear down', 'Netty')).toMatchObject({ matched: true, rest: 'landing gear down' })
    expect(matchWakePrefix('that eight landing gear down', 'Netty').matched).toBe(true)
    expect(stripKeyphrase('at eight landing gear down', 'Netty')).toEqual({ matched: true, rest: 'landing gear down' })
    expect(parseCommand('at eight landing gear down', 'Netty', true)).toMatchObject({
      kind: 'action',
      actionName: 'v_toggle_landing_system',
      desired: 'on',
      soundEvent: 'gear_down'
    })
  })

  it('does not apply Netty aliases to a different configured wake word', () => {
    expect(stripKeyphrase('at eight landing gear down', 'Computer').matched).toBe(false)
  })
})
