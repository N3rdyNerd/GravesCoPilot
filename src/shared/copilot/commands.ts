import type { CopilotState, ParsedCommand, StatusQuery, TriggerableAction } from '../types'
import type { PowerIntent } from '../power'
import { stripFillers, tokenScore, tokenizeCommand } from './fuzzy'
import type { SoundEvent } from '../soundpack'

export interface CommandSpec {
  phrases: string[]
  actionName?: string
  query?: StatusQuery
  desired?: 'on' | 'off' | 'toggle'
  label: string
  soundEvent?: SoundEvent
}

export const COMMAND_CATALOG: CommandSpec[] = [
  { phrases: ['landing gear up', 'gear up', 'raise gear', 'retract gear', 'raise the gear'], actionName: 'v_toggle_landing_system', desired: 'off', label: 'Landing gear up', soundEvent: 'gear_up' },
  { phrases: ['landing gear down', 'gear down', 'lower gear', 'deploy gear', 'drop gear', 'drop the gear'], actionName: 'v_toggle_landing_system', desired: 'on', label: 'Landing gear down', soundEvent: 'gear_down' },
  { phrases: ['landing gear', 'toggle gear', 'toggle landing gear'], actionName: 'v_toggle_landing_system', desired: 'toggle', label: 'Toggle landing gear' },
  { phrases: ['lights on', 'exterior lights on', 'headlights on'], actionName: 'v_lights', desired: 'on', label: 'Lights on' },
  { phrases: ['lights off', 'exterior lights off', 'headlights off'], actionName: 'v_lights', desired: 'off', label: 'Lights off' },
  { phrases: ['toggle lights', 'lights', 'headlights', 'exterior lights'], actionName: 'v_lights', desired: 'toggle', label: 'Toggle lights' },
  { phrases: ['open doors', 'doors open', 'pop doors', 'pop the doors'], actionName: 'v_toggle_all_doors', desired: 'on', label: 'Open doors', soundEvent: 'doors_open' },
  { phrases: ['close doors', 'doors close', 'doors closed'], actionName: 'v_toggle_all_doors', desired: 'off', label: 'Close doors', soundEvent: 'doors_close' },
  { phrases: ['toggle doors', 'doors'], actionName: 'v_toggle_all_doors', desired: 'toggle', label: 'Toggle doors' },
  { phrases: ['lock doors', 'doors lock'], actionName: 'v_toggle_all_doorlocks', desired: 'on', label: 'Lock doors' },
  { phrases: ['unlock doors', 'doors unlock'], actionName: 'v_toggle_all_doorlocks', desired: 'off', label: 'Unlock doors' },
  { phrases: ['power on', 'ship power on', 'power up', 'power up the ship', 'flight ready', 'turn the ship on', 'start her up'], actionName: 'v_power_toggle', desired: 'on', label: 'Power on', soundEvent: 'ship_power_on' },
  { phrases: ['power off', 'ship power off', 'power down', 'shut down the ship', 'shut down'], actionName: 'v_power_toggle', desired: 'off', label: 'Power off', soundEvent: 'ship_power_off' },
  { phrases: ['toggle power', 'power'], actionName: 'v_power_toggle', desired: 'toggle', label: 'Toggle power' },
  { phrases: ['engines on', 'thrusters on'], actionName: 'v_power_toggle_thrusters', desired: 'on', label: 'Engines on' },
  { phrases: ['engines off', 'thrusters off'], actionName: 'v_power_toggle_thrusters', desired: 'off', label: 'Engines off' },
  { phrases: ['shields on'], actionName: 'v_power_toggle_shields', desired: 'on', label: 'Shields on' },
  { phrases: ['shields off'], actionName: 'v_power_toggle_shields', desired: 'off', label: 'Shields off' },
  { phrases: ['weapons on'], actionName: 'v_power_toggle_weapons', desired: 'on', label: 'Weapons on' },
  { phrases: ['weapons off'], actionName: 'v_power_toggle_weapons', desired: 'off', label: 'Weapons off' },
  { phrases: ['master mode scm', 'scm mode', 'combat mode', 'switch to scm'], actionName: 'v_master_mode_set_scm', desired: 'on', label: 'Master mode SCM', soundEvent: 'mode_combat' },
  { phrases: ['master mode nav', 'nav mode', 'navigation mode', 'switch to nav'], actionName: 'v_master_mode_set_nav', desired: 'on', label: 'Master mode NAV', soundEvent: 'mode_nav' },
  { phrases: ['stealth mode', 'master mode stealth'], actionName: 'v_master_mode_set_stealth', desired: 'on', label: 'Master mode stealth' },
  { phrases: ['mining mode'], actionName: 'v_operator_mode_cycle_forward', desired: 'toggle', label: 'Mining mode', soundEvent: 'mode_mining' },
  { phrases: ['salvage mode'], actionName: 'v_operator_mode_cycle_forward', desired: 'toggle', label: 'Salvage mode', soundEvent: 'mode_salvage' },
  { phrases: ['scanning mode', 'scan mode', 'scanner mode'], actionName: 'v_operator_mode_cycle_forward', desired: 'toggle', label: 'Scanning mode' },
  { phrases: ['quantum mode', 'quantum navigation'], actionName: 'v_operator_mode_cycle_forward', desired: 'toggle', label: 'Quantum mode' },
  { phrases: ['open starmap', 'starmap', 'open map', 'mobiglas', 'mobiglass', 'comms'], actionName: 'mobiglas', desired: 'toggle', label: 'Open Starmap', soundEvent: 'starmap_open' },
  { phrases: ['vtol', 'toggle vtol'], actionName: 'v_vtol_toggle', desired: 'toggle', label: 'Toggle VTOL' },
  { phrases: ['couple', 'decouple', 'coupled', 'decoupled'], actionName: 'v_ifcs_vector_decoupling_toggle', desired: 'toggle', label: 'Coupled / Decoupled' },
  { phrases: ['cruise control', 'cruise'], actionName: 'v_ifcs_cruise_control_toggle', desired: 'toggle', label: 'Cruise control' },
  { phrases: ['space brake', 'spacebrake'], actionName: 'v_ifcs_space_brake', desired: 'toggle', label: 'Space brake' },
  { phrases: ['esp', 'toggle esp'], actionName: 'v_ifcs_esp_toggle', desired: 'toggle', label: 'ESP' },
  { phrases: ['g safe', 'gsafe', 'g-safe'], actionName: 'v_ifcs_gsafe_toggle', desired: 'toggle', label: 'G-Safe' },
  { phrases: ['speed limiter', 'limiter'], actionName: 'v_ifcs_speed_limiter_toggle', desired: 'toggle', label: 'Speed limiter' },
  { phrases: ['night vision', 'nvg'], actionName: 'v_light_amplification_toggle', desired: 'toggle', label: 'Night Vision' },
  { phrases: ['request docking', 'request landing', 'call atc', 'docking permission', 'docking clearance'], actionName: 'v_docking_request', desired: 'toggle', label: 'Request docking', soundEvent: 'docking_request' },
  { phrases: ['spool quantum', 'spool jump', 'spool drive'], actionName: 'v_quantum_spool', desired: 'on', label: 'Spool quantum', soundEvent: 'quantum_spooling' },
  { phrases: ['engage jump', 'engage quantum', 'punch it', 'quantum jump'], actionName: 'v_quantum_engage', desired: 'on', label: 'Engage quantum', soundEvent: 'quantum_engaged' },
  { phrases: ['cancel jump', 'abort jump', 'cancel quantum'], actionName: 'v_quantum_abort', desired: 'off', label: 'Cancel quantum' },
  { phrases: ['ping radar', 'radar ping', 'ping'], actionName: 'v_radar_ping', desired: 'toggle', label: 'Radar ping' },
  { phrases: ['status report', 'status', 'report'], query: 'status', label: 'Status report' },
  { phrases: ['fuel check', 'fuel status', 'fuel'], query: 'fuel', label: 'Fuel check' },
  { phrases: ['shield status', 'shields', 'shield check'], query: 'shields', label: 'Shield status' },
  { phrases: ['crime stat', 'crimestat', 'wanted level'], query: 'crimestat', label: 'CrimeStat' },
  { phrases: ['vitals', 'health check', 'how am i'], query: 'vitals', label: 'Vitals' },
  { phrases: ['quantum status', 'quantum check', 'jump status'], query: 'quantum', label: 'Quantum status' },
  { phrases: ['where am i', 'location', 'current location'], query: 'location', label: 'Location' },
  { phrases: ['contract', 'mission', 'current contract'], query: 'contract', label: 'Contract' },
  { phrases: ['next stop', 'itinerary', 'next waypoint'], query: 'itinerary', label: 'Next stop' }
]

export function normalizeSpeech(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function stripKeyphrase(utterance: string, keyphrase: string): { matched: boolean; rest: string } {
  const spoken = normalizeSpeech(utterance)
  const wake = normalizeSpeech(keyphrase)
  if (!wake) return { matched: true, rest: spoken }
  if (spoken === wake) return { matched: true, rest: '' }
  if (spoken.startsWith(`${wake} `)) return { matched: true, rest: spoken.slice(wake.length).trim() }
  return { matched: false, rest: spoken }
}

function systemFrom(text: string): import('../power').PowerSystem | null {
  if (/\bshields?\b/.test(text)) return 'shields'
  if (/\bweapons?\b/.test(text)) return 'weapons'
  if (/\b(engines?|thrusters?)\b/.test(text)) return 'engines'
  return null
}

export function parsePowerIntent(text: string): PowerIntent | null {
  const spoken = tokenizeCommand(text).join(' ')
  if (/\b(reset power( levels)?|balance power|equalize power)\b/.test(spoken)) return { kind: 'balance' }
  const system = systemFrom(spoken)
  if (!system) return null
  if (/\b(max|full|all) power\b/.test(spoken) || /\bmax (shields?|weapons?|engines?)\b/.test(spoken)) {
    return { kind: 'max', system }
  }
  if (/\bhalf power\b/.test(spoken) || /\b50\s*(percent|%)\b/.test(spoken) || /\b50 percent\b/.test(spoken)) {
    return { kind: 'half', system, percent: 50 }
  }
  const percent = spoken.match(/\b(\d{1,3})\s*(percent|%)\b/)
  if (percent) return { kind: 'percent', system, percent: Number(percent[1]) }
  if (/\b(remaining|rest of) power\b/.test(spoken) || /\bgive remaining\b/.test(spoken)) {
    return { kind: 'remaining', system }
  }
  return null
}

function commandFromSpec(spec: CommandSpec, phrase: string): ParsedCommand {
  if (spec.query) return { kind: 'query', phrase, query: spec.query, label: spec.label }
  return {
    kind: 'action',
    phrase,
    actionName: spec.actionName,
    desired: spec.desired,
    label: spec.label,
    soundEvent: spec.soundEvent
  }
}

export function parseCommand(utterance: string, keyphrase: string, requireKeyphrase: boolean): ParsedCommand | null {
  const spoken = normalizeSpeech(utterance)
  const stripped = stripKeyphrase(utterance, keyphrase)
  if (requireKeyphrase && !stripped.matched) return null
  const rest = stripped.matched ? stripped.rest : spoken
  if (!rest) return { kind: 'unknown', phrase: '' }

  const power = parsePowerIntent(rest)
  if (power) {
    return {
      kind: 'action',
      phrase: rest,
      actionName: 'power_allocate',
      label: power.kind === 'balance' ? 'Balance power' : `Power ${power.kind} ${power.system ?? ''}`.trim(),
      power,
      soundEvent: power.kind === 'balance' ? 'power_balance' : power.system === 'shields' && power.kind === 'max' ? 'power_shields_max' : power.system === 'engines' && power.kind === 'max' ? 'power_engines_max' : power.system === 'weapons' && power.kind === 'max' ? 'power_weapons_max' : 'power_adjust'
    }
  }

  const ranked = COMMAND_CATALOG.flatMap((spec) => spec.phrases.map((phrase) => ({ spec, phrase: normalizeSpeech(phrase) })))
    .sort((a, b) => b.phrase.length - a.phrase.length)

  for (const entry of ranked) {
    if (rest === entry.phrase) return commandFromSpec(entry.spec, rest)
  }

  const spokenTokens = stripFillers(tokenizeCommand(rest))
  if (!spokenTokens.length) return { kind: 'unknown', phrase: rest }
  let best: { spec: CommandSpec; score: number; phrase: string } | null = null
  for (const entry of ranked) {
    const phraseTokens = stripFillers(tokenizeCommand(entry.phrase))
    const extra = spokenTokens.filter((token) => !phraseTokens.some((word) => token === word || (word.length > 3 && token.length > 3 && Math.abs(token.length - word.length) <= 1)))
    if (extra.length) continue
    const score = tokenScore(spokenTokens, phraseTokens)
    if (!best || score > best.score) best = { spec: entry.spec, score, phrase: entry.phrase }
  }
  if (best && best.score >= 0.72) return commandFromSpec(best.spec, rest)

  return { kind: 'unknown', phrase: rest }
}

export function grammarPhrases(keyphrase: string): string[] {
  const wake = keyphrase.trim() || 'Computer'
  const phrases = new Set<string>()
  for (const spec of COMMAND_CATALOG) {
    for (const phrase of spec.phrases) {
      phrases.add(phrase)
      phrases.add(`${wake} ${phrase}`)
      phrases.add(`${wake}, ${phrase}`)
    }
  }
  for (const extra of [
    'half power to shields',
    'half power to engines',
    'half power to weapons',
    'all power to shields',
    'all power to engines',
    'all power to weapons',
    'give remaining power to engines',
    'give remaining power to shields',
    'give remaining power to weapons',
    'reset power levels',
    'reset power',
    'power up the ship',
    'drop the gear',
    'pop the doors'
  ]) {
    phrases.add(extra)
    phrases.add(`${wake} ${extra}`)
  }
  return [...phrases]
}

export function shouldTriggerToggle(
  actionName: string,
  desired: 'on' | 'off' | 'toggle' | undefined,
  state: CopilotState
): boolean {
  if (!desired || desired === 'toggle') return true
  if (actionName === 'v_toggle_landing_system') {
    const gear = state.flight?.gear
    if (!gear || gear === 'UNSPECIFIED') return true
    const down = gear === 'DEPLOYED' || gear === 'DEPLOYING'
    return desired === 'on' ? !down : down
  }
  if (actionName === 'v_lights') {
    if (state.flight?.lights === null || state.flight?.lights === undefined) return true
    return desired === 'on' ? !state.flight.lights : state.flight.lights
  }
  if (actionName === 'v_toggle_all_doors') {
    const doors = state.flight?.doorsOpen
    if (!doors || doors === 'UNSPECIFIED') return true
    const open = doors === 'OPENED'
    return desired === 'on' ? !open : open
  }
  if (actionName === 'v_power_toggle') {
    const on = state.power?.powerplants
    if (on === null || on === undefined) return true
    return desired === 'on' ? !on : on
  }
  if (actionName === 'v_power_toggle_thrusters') {
    const on = state.power?.engines
    if (on === null || on === undefined) return true
    return desired === 'on' ? !on : on
  }
  if (actionName === 'v_power_toggle_shields') {
    const on = state.power?.shields
    if (on === null || on === undefined) return true
    return desired === 'on' ? !on : on
  }
  if (actionName === 'v_power_toggle_weapons') {
    const on = state.power?.weapons
    if (on === null || on === undefined) return true
    return desired === 'on' ? !on : on
  }
  return true
}

export function resolveActionName(requested: string, available: TriggerableAction[]): string {
  if (available.some((action) => action.actionName === requested)) return requested
  if (requested === 'v_master_mode_cycle' || requested === 'v_master_mode_set_nav') {
    const nav = available.find((action) => /master_mode/.test(action.actionName) && /nav/i.test(action.actionName))
    if (nav) return nav.actionName
    const cycle = available.find((action) => /master_mode/.test(action.actionName))
    if (cycle) return cycle.actionName
  }
  if (requested === 'mobiglas') {
    const map = available.find((action) => /starmap|map|mobiglas/i.test(action.actionName))
    if (map) return map.actionName
  }
  const fuzzy = available.find((action) => action.actionName.replace(/^v_/, '').replace(/_/g, ' ') === requested.replace(/^v_/, '').replace(/_/g, ' '))
  if (fuzzy) return fuzzy.actionName
  const loose = available.find((action) => requested.split('_').filter((part) => part.length > 3).every((part) => action.actionName.includes(part)))
  return loose?.actionName ?? requested
}

export function operatorModeForLabel(label: string | undefined): SimulatorOperator | null {
  if (!label) return null
  if (/mining/i.test(label)) return 'MINING'
  if (/salvage/i.test(label)) return 'SALVAGE'
  if (/scan/i.test(label)) return 'SCANNING'
  if (/quantum mode/i.test(label)) return 'QUANTUM_NAVIGATION'
  return null
}

type SimulatorOperator = 'MINING' | 'SALVAGE' | 'SCANNING' | 'QUANTUM_NAVIGATION'

function pct(value: number | null | undefined): string {
  if (value === null || value === undefined) return 'unknown'
  return `${Math.round(value * 100)} percent`
}

export function speakQuery(query: StatusQuery, state: CopilotState): string {
  switch (query) {
    case 'status': {
      const ship = state.vehicle?.name ?? 'No ship'
      const mode = state.flight?.masterMode ?? 'unknown mode'
      const shields = pct(state.shields?.level)
      const hydrogen = pct(state.fuel?.hydrogen)
      return `${ship}. Context ${state.context}. Master mode ${mode}. Shields ${shields}. Hydrogen ${hydrogen}.`
    }
    case 'fuel':
      return `Hydrogen ${pct(state.fuel?.hydrogen)}. Quantum fuel ${pct(state.fuel?.quantum)}.`
    case 'shields': {
      const faces = state.shields?.faces ?? []
      const faceText = faces
        .map((face, index) => `${faceLabelSafe(index, faces.length)} ${pct(face)}`)
        .join(', ')
      return `Shields ${pct(state.shields?.level)}${faceText ? `. ${faceText}` : ''}.`
    }
    case 'crimestat': {
      const cs = state.vitals?.crimeStat
      if (cs === null || cs === undefined) return 'CrimeStat unknown.'
      if (cs === 0) return 'CrimeStat clear.'
      const place = state.vitals?.jurisdiction ?? state.vitals?.location
      return `CrimeStat ${cs}${place ? ` in ${place}` : ''}.`
    }
    case 'vitals':
      return `Health ${pct(state.vitals?.health.ratio)}. Oxygen ${pct(state.vitals?.oxygen.ratio)}. Heart rate ${state.vitals?.heartRate ?? 'unknown'}.`
    case 'quantum': {
      const qt = state.quantum
      if (!qt) return 'No quantum drive reading.'
      const eta = qt.etaSeconds !== null ? ` ETA ${Math.round(qt.etaSeconds)} seconds.` : ''
      return `Quantum drive ${qt.state ?? 'unknown'}. Spool ${pct(qt.spoolRatio)}.${eta}`
    }
    case 'location':
      return state.vitals?.location ? `You are at ${state.vitals.location}.` : 'Location unknown.'
    case 'contract':
      return state.contract?.tracked
        ? `${state.contract.title ?? 'Tracked contract'}. ${state.contract.objective ?? 'No objective text.'}`
        : 'No tracked contract.'
    case 'itinerary':
      return 'Check the itinerary panel for the next stop.'
  }
}

function faceLabelSafe(index: number, count: number): string {
  if (count <= 1) return 'Bubble'
  if (count === 2) return index === 0 ? 'Front' : 'Rear'
  return ['Front', 'Rear', 'Left', 'Right'][index] ?? `Face ${index + 1}`
}
