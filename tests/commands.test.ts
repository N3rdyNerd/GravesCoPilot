import { describe, expect, it } from 'vitest'
import { grammarPhrases, parseCommand, shouldTriggerToggle, speakQuery, stripKeyphrase } from '../src/shared/copilot/commands'
import { emptyState } from '../src/shared/telemetry/normalize'

describe('wake keyphrase and command parser', () => {
  it('accepts a user-chosen keyphrase such as Nettie', () => {
    expect(stripKeyphrase('Nettie, gear down', 'Nettie')).toEqual({ matched: true, rest: 'gear down' })
    expect(stripKeyphrase('Computer landing gear up', 'Nettie').matched).toBe(false)
  })

  it('parses Computer landing gear up and Nettie gear down onto the same action', () => {
    const up = parseCommand('Computer, landing gear up', 'Computer', true)
    const down = parseCommand('Nettie gear down', 'Nettie', true)
    expect(up).toMatchObject({ kind: 'action', actionName: 'v_toggle_landing_system', desired: 'off' })
    expect(down).toMatchObject({ kind: 'action', actionName: 'v_toggle_landing_system', desired: 'on' })
  })

  it('parses live status queries', () => {
    expect(parseCommand('Computer, status report', 'Computer', true)).toMatchObject({ kind: 'query', query: 'status' })
    expect(parseCommand('Nettie, fuel check', 'Nettie', true)).toMatchObject({ kind: 'query', query: 'fuel' })
    expect(parseCommand('Computer shield status', 'Computer', true)).toMatchObject({ kind: 'query', query: 'shields' })
    expect(parseCommand('Computer, crime stat', 'Computer', true)).toMatchObject({ kind: 'query', query: 'crimestat' })
  })

  it('lets the Command Test Bar skip the keyphrase', () => {
    expect(parseCommand('fuel check', 'Computer', false)).toMatchObject({ kind: 'query', query: 'fuel' })
  })

  it('does not treat a different wake word as the configured keyphrase', () => {
    expect(parseCommand('Nettie, gear down', 'Computer', true)).toBeNull()
    expect(parseCommand('Computer, gear down', 'Nettie', true)).toBeNull()
  })

  it('does not toggle landing gear when it is already in the requested state', () => {
    const state = emptyState()
    state.flight = {
      speed: 0,
      altitude: 0,
      radarAltitude: 0,
      verticalSpeed: 0,
      heading: 0,
      boostEngaged: false,
      boostReserves: 1,
      gCurrent: 1,
      gPeak: 1,
      landed: true,
      gear: 'DEPLOYED',
      vtol: 'RETRACTED',
      lights: true,
      doorsOpen: 'CLOSED',
      doorsLocked: 'UNLOCKED',
      masterMode: 'SCM',
      masterModeRaw: 'SCM',
      masterModeSpooled: true
    }
    expect(shouldTriggerToggle('v_toggle_landing_system', 'on', state)).toBe(false)
    expect(shouldTriggerToggle('v_toggle_landing_system', 'off', state)).toBe(true)
  })

  it('builds a Windows grammar that includes the chosen keyphrase', () => {
    const phrases = grammarPhrases('Nettie')
    expect(phrases.some((phrase) => phrase.toLowerCase().includes('nettie landing gear up'))).toBe(true)
  })

  it('understands natural power and ship phrases', () => {
    expect(parseCommand('half power to shields', 'Computer', false)).toMatchObject({ power: { kind: 'half', system: 'shields' } })
    expect(parseCommand('give remaining power to engines', 'Computer', false)).toMatchObject({ power: { kind: 'remaining', system: 'engines' } })
    expect(parseCommand('reset power levels', 'Computer', false)).toMatchObject({ power: { kind: 'balance' } })
    expect(parseCommand('power up the ship', 'Computer', false)).toMatchObject({ actionName: 'v_power_toggle', desired: 'on' })
    expect(parseCommand('drop the gear', 'Computer', false)).toMatchObject({ actionName: 'v_toggle_landing_system', desired: 'on' })
    expect(parseCommand('pop the doors', 'Computer', false)).toMatchObject({ actionName: 'v_toggle_all_doors', desired: 'on' })
  })

  it('speaks current telemetry for a fuel check', () => {
    const state = emptyState()
    state.fuel = { hydrogen: 0.5, quantum: 0.25 }
    expect(speakQuery('fuel', state)).toContain('50 percent')
    expect(speakQuery('fuel', state)).toContain('25 percent')
  })
})
