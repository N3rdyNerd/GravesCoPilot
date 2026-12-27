import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { APP_NAME, INSTALLER_NAME } from '../src/shared/branding'
import { defaultConfig } from '../src/shared/config'
import { NETTY_SLOTS } from '../src/shared/netty-slots'
import { parseNettyManifest, pickVariation, summarizeManifest } from '../src/shared/voice-pack'
import { grammarPhrases, parseCommand } from '../src/shared/copilot/commands'
import { isMarkCancel, isMarkExecute, stripOnMyMark } from '../src/shared/on-my-mark'
import { QuantumEtaEngine } from '../src/shared/quantum-eta'
import { ChatterEngine } from '../src/shared/chatter'
import { emptyState } from '../src/shared/telemetry/normalize'
import type { CopilotState } from '../src/shared/types'
import { shouldSpeakTts } from '../src/shared/audio-policy'

function traveling(eta: number, state = 'TRAVELING'): CopilotState {
  return {
    ...emptyState(),
    quantum: {
      state,
      spoolRatio: 1,
      calibrationRatio: 1,
      destination: 'Hurston',
      etaSeconds: eta,
      remainingDistanceM: eta * 1000
    }
  }
}

describe('alpha.7 branding and Netty pack', () => {
  it('rebrands the product and keeps the Netty wake default', () => {
    expect(APP_NAME).toBe('O.R.B.I.T. CoPilot')
    expect(INSTALLER_NAME).toBe('ORBIT-CoPilot-Setup.exe')
    expect(defaultConfig().keyphrase).toBe('Netty')
    expect(defaultConfig().chatter).toBe('normal')
    expect(defaultConfig().markTimeoutSec).toBe(45)
  })

  it('lists every requested Netty slot', () => {
    expect(NETTY_SLOTS).toContain('startup_greeting')
    expect(NETTY_SLOTS).toContain('quantum_eta_10s')
    expect(NETTY_SLOTS).toContain('mark_armed')
    expect(NETTY_SLOTS).toContain('chatter_combat_clear')
    expect(NETTY_SLOTS).toContain('helmet_medpen')
    expect(new Set(NETTY_SLOTS).size).toBe(NETTY_SLOTS.length)
    expect(NETTY_SLOTS.length).toBe(88)
  })

  it('loads the baked-in Netty pack with 88 slots and 285 clips', () => {
    const root = join(process.cwd(), 'resources/voice-packs/netty')
    const manifest = parseNettyManifest(JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8')))
    const status = summarizeManifest(manifest, root)
    expect(status.present).toBe(true)
    expect(status.packId).toBe('netty-default')
    expect(status.filledSlots).toBe(88)
    expect(status.clipCount).toBe(285)
    expect(status.missingSlots).toEqual([])
    for (const slot of NETTY_SLOTS) {
      const clips = manifest.slots[slot] ?? []
      expect(clips.length).toBeGreaterThanOrEqual(2)
      for (const clip of clips) {
        expect(existsSync(join(root, clip.file))).toBe(true)
      }
    }
    const diskClips = readdirSync(join(root, 'audio'), { recursive: true }).filter((name) => String(name).endsWith('.mp3'))
    expect(diskClips).toHaveLength(285)
  })

  it('parses a Netty manifest and never repeats a variation back-to-back', () => {
    const manifest = parseNettyManifest({
      packId: 'netty-default',
      name: 'Netty (Built-in Default AI)',
      version: '1.0.0',
      slots: {
        gear_down: [
          { file: 'audio/gear_down/gear_down_01.mp3', text: 'Gear down.' },
          { file: 'audio/gear_down/gear_down_02.mp3', text: 'Landing gear deployed.' }
        ]
      }
    })
    expect(manifest.slots.gear_down).toHaveLength(2)
    const first = pickVariation(manifest.slots.gear_down ?? [], null, () => 0)
    const second = pickVariation(manifest.slots.gear_down ?? [], first, () => 0)
    expect(second?.file).not.toBe(first?.file)
    expect(summarizeManifest(null, '/tmp/netty').present).toBe(false)
  })

  it('falls back to TTS when no clip played', () => {
    expect(shouldSpeakTts(false, { soundPackEnabled: false, ttsFallback: false })).toBe(true)
    expect(shouldSpeakTts(true, { soundPackEnabled: false, ttsFallback: true })).toBe(false)
  })
})

describe('quantum ETA, On My Mark, chatter, and Netty grammar', () => {
  it('fires each quantum milestone once per jump', () => {
    const engine = new QuantumEtaEngine()
    const start = engine.evaluate(traveling(360))
    expect(start.map((event) => event.id)).toContain('qt-eta-quantum_eta_long')
    const five = engine.evaluate(traveling(299))
    expect(five.map((event) => event.id)).toContain('qt-eta-quantum_eta_5m')
    const again = engine.evaluate(traveling(290))
    expect(again.map((event) => event.id)).not.toContain('qt-eta-quantum_eta_5m')
    engine.evaluate(traveling(9))
    const arrived = engine.evaluate(traveling(0, 'COOLDOWN'))
    expect(arrived.map((event) => event.id)).toContain('qt-arrive')
  })

  it('detects an interrupted quantum jump', () => {
    const engine = new QuantumEtaEngine()
    engine.evaluate(traveling(180))
    engine.evaluate(traveling(180, 'IDLE'), 1_000)
    const dropped = engine.evaluate(traveling(180, 'IDLE'), 1_800)
    expect(dropped.map((event) => event.id)).toContain('qt-interdicted')
  })

  it('arms On My Mark and accepts open trigger words', () => {
    expect(parseCommand('Netty, jump on my mark', 'Netty', true)).toMatchObject({ kind: 'arm', soundEvent: 'mark_armed' })
    expect(stripOnMyMark('drop gear on my mark')).toEqual({ armed: true, rest: 'drop gear' })
    expect(isMarkExecute('Mark')).toBe(true)
    expect(isMarkExecute('go')).toBe(true)
    expect(isMarkCancel('stand down')).toBe(true)
    expect(grammarPhrases('Netty', true).map((phrase) => phrase.toLowerCase())).toContain('mark')
  })

  it('parses Netty companion, helmet, and targeting phrases', () => {
    expect(parseCommand('Netty, quiet', 'Netty', true)).toMatchObject({ kind: 'companion', companion: 'quiet' })
    expect(parseCommand('Netty, talk to me', 'Netty', true)).toMatchObject({ companion: 'chatter_resume' })
    expect(parseCommand('Netty, flashlight', 'Netty', true)).toMatchObject({ soundEvent: 'helmet_flashlight' })
    expect(parseCommand('Netty, medpen', 'Netty', true)).toMatchObject({ soundEvent: 'helmet_medpen' })
    expect(parseCommand('Netty, target nearest hostile', 'Netty', true)).toMatchObject({ soundEvent: 'target_nearest_hostile' })
    expect(parseCommand('Netty', 'Netty', true)).toMatchObject({ soundEvent: 'wake_summon' })
  })

  it('silences chatter during combat and after a recent alert', () => {
    const engine = new ChatterEngine()
    const cruise = { ...emptyState(), context: 'pilot' as const, flight: { masterMode: 'NAVIGATION' } as CopilotState['flight'] }
    engine.noteAlert(1000)
    expect(engine.evaluate(cruise, 'chatty', { armed: false, now: 2000 })).toBeNull()
    const combat = { ...cruise, flight: { masterMode: 'SCM' } as CopilotState['flight'] }
    expect(engine.evaluate(combat, 'chatty', { armed: false, now: 50_000 })).toBeNull()
    expect(engine.evaluate(cruise, 'off', { armed: false, now: 80_000 })).toBeNull()
    expect(engine.evaluate(cruise, 'chatty', { armed: true, now: 90_000 })).toBeNull()
  })
})
