import { describe, expect, it } from 'vitest'
import { parseCommand } from '../src/shared/copilot/commands'
import { arriveIfMatched, courseMismatch, sampleItinerary } from '../src/shared/itinerary'
import { deriveMode, headerModeActive } from '../src/shared/modes'
import { matchSoundPack, pickClip } from '../src/shared/soundpack'
import { emptyState, normalizeFrame } from '../src/shared/telemetry/normalize'
import { SimulatorEngine } from '../src/shared/simulator/engine'

describe('mode switching', () => {
  it('derives NAV, SCM, mining, and EVA from telemetry', () => {
    const sim = new SimulatorEngine()
    sim.setControls({ masterMode: 'NAVIGATION', operatorMode: 'FLIGHT' })
    expect(deriveMode(normalizeFrame(sim.tick()))).toBe('nav')
    sim.setControls({ masterMode: 'SCM', operatorMode: 'MINING' })
    expect(deriveMode(normalizeFrame(sim.tick()))).toBe('mining')
    sim.setControls({ locomotion: 'EVA', context: 'on-foot' })
    expect(deriveMode(normalizeFrame(sim.tick()))).toBe('eva')
  })

  it('parses combat, nav, mining, and quantum voice commands', () => {
    expect(parseCommand('combat mode', 'Computer', false)).toMatchObject({ actionName: 'v_master_mode_set_scm' })
    expect(parseCommand('nav mode', 'Computer', false)).toMatchObject({ actionName: 'v_master_mode_set_nav' })
    expect(parseCommand('mining mode', 'Computer', false)).toMatchObject({ bridgeMode: 'mining' })
    expect(parseCommand('quantum mode', 'Computer', false)).toMatchObject({ label: 'Quantum mode' })
  })

  it('highlights master mode and operator mode independently', () => {
    const sim = new SimulatorEngine()
    sim.setControls({ masterMode: 'NAVIGATION', operatorMode: 'MINING' })
    const state = normalizeFrame(sim.tick())
    expect(headerModeActive('nav', state, 'scm', true)).toBe(true)
    expect(headerModeActive('mining', state, 'scm', true)).toBe(true)
    expect(headerModeActive('scm', state, 'scm', true)).toBe(false)
  })

  it('reports master mode spooling from the simulator', () => {
    const sim = new SimulatorEngine()
    sim.setControls({ masterModeSpooling: true })
    expect(normalizeFrame(sim.tick()).flight?.masterModeSpooled).toBe(false)
  })
})

describe('itinerary arrival and mismatch', () => {
  it('checks off the active stop when location hierarchy matches', () => {
    const state = emptyState()
    state.vitals = {
      health: { current: 100, max: 100, ratio: 1 },
      oxygen: { current: 1, max: 1, ratio: 1 },
      hunger: { current: 1, max: 1, ratio: 1 },
      thirst: { current: 1, max: 1, ratio: 1 },
      bodyTemp: { current: 36, max: 42, ratio: 1 },
      heartRate: 70,
      gravity: 1,
      radiation: 0,
      externalTemp: 20,
      breathable: true,
      uec: 1,
      crimeStat: 0,
      location: 'Seraphim Station',
      locationHierarchy: ['Stanton', 'Crusader', 'Seraphim Station'],
      jurisdiction: 'UEE',
      locomotion: 'SEATED',
      operatorMode: 'FLIGHT',
      playerName: 'Graves'
    }
    const itinerary = sampleItinerary()
    itinerary.activeIndex = 2
    const arrived = arriveIfMatched(state, itinerary)
    expect(arrived.announcement).toContain('Arrived at Seraphim Station')
    expect(arrived.announcement).toContain('Next stop: Baijini Point')
    expect(arrived.itinerary.stops[2].done).toBe(true)
    expect(arrived.itinerary.activeIndex).toBe(3)
  })

  it('flags a quantum destination that does not match the active stop', () => {
    const state = emptyState()
    state.quantum = {
      state: 'TRAVELING',
      spoolRatio: 1,
      calibrationRatio: 1,
      destination: 'Hurston',
      etaSeconds: 40,
      remainingDistanceM: 120000
    }
    expect(courseMismatch(state, sampleItinerary())).toBe(true)
    state.quantum.destination = 'Port Tressler'
    expect(courseMismatch(state, sampleItinerary())).toBe(false)
  })
})

describe('sound pack matching', () => {
  it('maps clip folders and names onto co-pilot events', () => {
    const matches = matchSoundPack([
      { path: '/pack/shields/low_01.wav', name: 'low_01.wav', folder: 'shields' },
      { path: '/pack/quantum/spooling.ogg', name: 'spooling.ogg', folder: 'quantum' },
      { path: '/pack/mining/start.mp3', name: 'start.mp3', folder: 'mining' }
    ])
    expect(matches.shields_low).toContain('/pack/shields/low_01.wav')
    expect(matches.quantum_spooling).toContain('/pack/quantum/spooling.ogg')
    expect(matches.mode_mining).toContain('/pack/mining/start.mp3')
  })

  it('does not map shields_low onto stand down yellow alert', () => {
    const matches = matchSoundPack([
      { path: '/hcs/stand down yellow alert confirmed.mp3', name: 'stand down yellow alert confirmed.mp3', folder: '' },
      { path: '/hcs/Power Management/All power to shields.mp3', name: 'All power to shields.mp3', folder: 'Power Management' },
      { path: '/hcs/Power Management/Balance power back to engines systems and weapons.mp3', name: 'Balance power back to engines systems and weapons.mp3', folder: 'Power Management' }
    ])
    expect(matches.shields_low).not.toContain('/hcs/stand down yellow alert confirmed.mp3')
    expect(matches.power_shields_max).toContain('/hcs/Power Management/All power to shields.mp3')
    expect(matches.power_balance).toContain('/hcs/Power Management/Balance power back to engines systems and weapons.mp3')
  })

  it('picks a variation without immediately repeating the last clip', () => {
    const paths = ['a.wav', 'b.wav', 'c.wav']
    const first = pickClip(paths, null, () => 0)
    const second = pickClip(paths, first, () => 0)
    expect(first).toBe('a.wav')
    expect(second).not.toBe(first)
  })
})
