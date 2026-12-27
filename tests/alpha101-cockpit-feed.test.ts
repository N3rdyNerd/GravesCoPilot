import { describe, expect, it } from 'vitest'
import { cockpitFeedLines, formatCockpitFeed } from '../src/shared/cockpit-feed'

describe('alpha.10.1 cockpit feed', () => {
  it('hides raw diagnostics and keeps clean Netty lines', () => {
    expect(formatCockpitFeed({ at: 1, kind: 'mic', message: 'whisper error: Requested device not found' })).toBeNull()
    expect(formatCockpitFeed({ at: 1, kind: 'mic', message: 'error: Windows speech recognition runs on Windows. Use the Command Test Bar on this machine.' })).toBeNull()
    expect(formatCockpitFeed({ at: 1, kind: 'audio', message: 'chatter-chatter_combat_clear -> chatter_combat_clear clip /workspace/resources/voice-packs/netty/audio/chatter/combat_clear_03.mp3' })).toBeNull()
    expect(formatCockpitFeed({ at: 1, kind: 'mode', message: 'Mode nav · auto · raw masterMode=VEHICLE_MASTER_MODE_NAVIGATION · normalized=NAVIGATION · master mode NAV' })).toBeNull()
    expect(formatCockpitFeed({ at: 1, kind: 'mic', message: 'error: Windows speech recognition runs on Windows. Use the Command Test Bar on this machine.' })).toBeNull()

    const callout = formatCockpitFeed({ at: Date.parse('2026-12-27T14:27:00'), kind: 'parser', message: '⚠ Hydrogen at twenty-five percent.' })
    expect(callout?.text).toBe('NETTY: Hydrogen at twenty-five percent.')
    expect(callout?.muteable).toBe(true)

    const command = formatCockpitFeed({ at: 2, kind: 'parser', message: 'call for takeoff → Simulator applied v_docking_request' })
    expect(command?.text).toBe('NETTY: call for takeoff')
  })

  it('returns only the newest clean lines', () => {
    const lines = cockpitFeedLines([
      { at: 3, kind: 'parser', message: '⚠ Hydrogen at twenty-five percent.' },
      { at: 2, kind: 'mic', message: 'whisper error: Requested device not found' },
      { at: 1, kind: 'parser', message: 'gear down → Landing gear down' }
    ])
    expect(lines.map((line) => line.text)).toEqual(['NETTY: Hydrogen at twenty-five percent.', 'NETTY: Landing gear down'])
  })
})
