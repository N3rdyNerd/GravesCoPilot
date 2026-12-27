import { describe, expect, it } from 'vitest'
import { formatEventLog, pushLog } from '../src/shared/event-log'
import { parseSpeechLine } from '../src/shared/speech-events'
import { eventForCallout, matchSoundPack } from '../src/shared/soundpack'
import { grammarPhrases } from '../src/shared/copilot/commands'

const heat = {
  path: '/hcs/Excessive heat is damaging the ship.mp3',
  name: 'Excessive heat is damaging the ship.mp3',
  folder: 'Systems and Displays'
}

describe('dedicated vitals sound slots', () => {
  it('maps oxygen, radiation, and high G callouts to their own events', () => {
    expect(eventForCallout('o2')).toBe('oxygen_low')
    expect(eventForCallout('rad')).toBe('radiation_high')
    expect(eventForCallout('g-high')).toBe('high_g')
  })

  it('never maps the heat clip onto oxygen, radiation, high G, or master caution', () => {
    const matches = matchSoundPack([
      heat,
      { path: '/hcs/Oxygen low.mp3', name: 'Oxygen low.mp3', folder: 'Systems and Displays' },
      { path: '/hcs/Radiation warning.mp3', name: 'Radiation warning.mp3', folder: 'Systems and Displays' },
      { path: '/hcs/High G force.mp3', name: 'High G force.mp3', folder: 'Systems and Displays' },
      { path: '/hcs/Master caution.mp3', name: 'Master caution.mp3', folder: 'Systems and Displays' }
    ])
    expect(matches.oxygen_low).not.toContain(heat.path)
    expect(matches.radiation_high).not.toContain(heat.path)
    expect(matches.high_g).not.toContain(heat.path)
    expect(matches.master_caution).not.toContain(heat.path)
    expect(matches.oxygen_low).toContain('/hcs/Oxygen low.mp3')
    expect(matches.radiation_high).toContain('/hcs/Radiation warning.mp3')
    expect(matches.high_g).toContain('/hcs/High G force.mp3')
    expect(matches.master_caution).toContain('/hcs/Master caution.mp3')
  })
})

describe('structured speech events', () => {
  it('parses ready, heard, rejected, and error JSON lines', () => {
    expect(parseSpeechLine('{"type":"ready","recognizer":"Microsoft Speech Recognizer","phrases":120}')).toMatchObject({
      type: 'ready',
      phrases: 120
    })
    expect(parseSpeechLine('{"type":"heard","text":"Computer drop the gear","confidence":0.84,"grammar":"dictation"}')).toMatchObject({
      type: 'heard',
      grammar: 'dictation'
    })
    expect(parseSpeechLine('{"type":"rejected","text":"noise","confidence":0.31}')).toMatchObject({ type: 'rejected' })
    expect(parseSpeechLine('{"type":"error","message":"No microphone"}')).toMatchObject({ type: 'error', message: 'No microphone' })
  })
})

describe('event and voice log', () => {
  it('keeps the newest entries and exports plain text', () => {
    const entries = pushLog([], { at: Date.parse('2026-12-25T16:00:00.000Z'), kind: 'mic', message: 'heard "drop the gear" · 0.84 · commands' })
    expect(formatEventLog(entries)).toContain('[mic] heard "drop the gear"')
    expect(formatEventLog(entries)).toContain('2026-12-25T16:00:00.000Z')
  })
})

describe('windows grammar coverage', () => {
  it('includes natural power and gear phrases', () => {
    const phrases = grammarPhrases('Computer').map((phrase) => phrase.toLowerCase())
    expect(phrases.some((phrase) => phrase.includes('half power to shields'))).toBe(true)
    expect(phrases.some((phrase) => phrase.includes('give remaining power to engines'))).toBe(true)
    expect(phrases.some((phrase) => phrase.includes('reset power levels'))).toBe(true)
    expect(phrases.some((phrase) => phrase.includes('power up the ship'))).toBe(true)
    expect(phrases.some((phrase) => phrase.includes('drop the gear'))).toBe(true)
    expect(phrases.some((phrase) => phrase.includes('pop the doors'))).toBe(true)
  })
})
