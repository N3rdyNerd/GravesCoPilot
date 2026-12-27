import { describe, expect, it } from 'vitest'
import { shouldSpeakTts } from '../src/shared/audio-policy'
import { balancePower, giveRemaining, halfPower, setShare } from '../src/shared/power'

describe('audio overlap policy', () => {
  it('never speaks TTS when a sound-pack clip played', () => {
    expect(shouldSpeakTts(true, { soundPackEnabled: true, ttsFallback: true })).toBe(false)
    expect(shouldSpeakTts(true, { soundPackEnabled: true, ttsFallback: false })).toBe(false)
  })

  it('uses TTS fallback only when no clip played', () => {
    expect(shouldSpeakTts(false, { soundPackEnabled: true, ttsFallback: false })).toBe(false)
    expect(shouldSpeakTts(false, { soundPackEnabled: true, ttsFallback: true })).toBe(true)
    expect(shouldSpeakTts(false, { soundPackEnabled: false, ttsFallback: false })).toBe(true)
  })
})

describe('power allocation math', () => {
  it('sets half shields and keeps the pool at 100', () => {
    const next = halfPower('shields')
    expect(next.shields).toBe(50)
    expect(next.weapons + next.shields + next.engines).toBe(100)
  })

  it('routes remaining power to engines from the other systems', () => {
    const current = setShare(balancePower(), 'shields', 50)
    const next = giveRemaining(current, 'engines')
    expect(next.engines).toBeGreaterThan(current.engines)
    expect(next.weapons + next.shields + next.engines).toBe(100)
  })

  it('balances power back to the default split', () => {
    expect(balancePower()).toEqual({ weapons: 33, shields: 33, engines: 34 })
  })
})
