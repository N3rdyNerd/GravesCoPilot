import type { CopilotState, ParsedCommand, StatusQuery, TriggerableAction } from '../types'
import type { PowerIntent } from '../power'
import { keywordScore, stripFillers, tokenScore, tokenizeCommand } from './fuzzy'
import { isMarkCancel, isMarkExecute, stripOnMyMark } from '../on-my-mark'
import { matchWakePrefix, wakeAliases } from '../wake-aliases'
import { learnedCommandFor } from '../learned-phrases'
import type { LearnedPhrase } from '../types'
import { matchBridgeVoice } from '../bridge'

export interface CommandSpec {
  phrases: string[]
  actionName?: string
  query?: StatusQuery
  desired?: 'on' | 'off' | 'toggle'
  label: string
  soundEvent?: string
}

export const COMMAND_CATALOG: CommandSpec[] = [
  { phrases: ['landing gear up', 'gear up', 'raise gear', 'retract gear', 'raise the gear', 'raise the landing gear', 'wheels up', 'stow gear', 'stow the gear'], actionName: 'v_toggle_landing_system', desired: 'off', label: 'Landing gear up', soundEvent: 'gear_up' },
  { phrases: ['landing gear down', 'gear down', 'lower gear', 'deploy gear', 'drop gear', 'drop the gear', 'put the gear down', 'wheels down', 'lower the landing gear'], actionName: 'v_toggle_landing_system', desired: 'on', label: 'Landing gear down', soundEvent: 'gear_down' },
  { phrases: ['landing gear', 'toggle gear', 'toggle landing gear'], actionName: 'v_toggle_landing_system', desired: 'toggle', label: 'Toggle landing gear' },
  { phrases: ['lights on', 'exterior lights on', 'headlights on', 'turn the lights on', 'turn lights on', 'ship lights on'], actionName: 'v_lights', desired: 'on', label: 'Lights on', soundEvent: 'lights_toggle' },
  { phrases: ['lights off', 'exterior lights off', 'headlights off', 'turn the lights off', 'turn lights off'], actionName: 'v_lights', desired: 'off', label: 'Lights off', soundEvent: 'lights_toggle' },
  { phrases: ['toggle lights', 'lights', 'headlights', 'exterior lights'], actionName: 'v_lights', desired: 'toggle', label: 'Toggle lights', soundEvent: 'lights_toggle' },
  { phrases: ['open doors', 'doors open', 'pop doors', 'pop the doors', 'open the doors', 'open ship doors'], actionName: 'v_toggle_all_doors', desired: 'on', label: 'Open doors', soundEvent: 'doors_toggle' },
  { phrases: ['close doors', 'doors close', 'doors closed', 'close the doors', 'shut the doors'], actionName: 'v_toggle_all_doors', desired: 'off', label: 'Close doors', soundEvent: 'doors_toggle' },
  { phrases: ['toggle doors', 'doors'], actionName: 'v_toggle_all_doors', desired: 'toggle', label: 'Toggle doors', soundEvent: 'doors_toggle' },
  { phrases: ['lock doors', 'doors lock'], actionName: 'v_toggle_all_doorlocks', desired: 'on', label: 'Lock doors' },
  { phrases: ['unlock doors', 'doors unlock'], actionName: 'v_toggle_all_doorlocks', desired: 'off', label: 'Unlock doors' },
  { phrases: ['power on', 'ship power on', 'power up', 'power up the ship', 'flight ready', 'turn the ship on', 'start her up', 'start the ship', 'bring her online', 'spool her up'], actionName: 'v_power_toggle', desired: 'on', label: 'Power on', soundEvent: 'power_on' },
  { phrases: ['power off', 'ship power off', 'power down', 'shut down the ship', 'shut down'], actionName: 'v_power_toggle', desired: 'off', label: 'Power off', soundEvent: 'power_off' },
  { phrases: ['toggle power', 'power'], actionName: 'v_power_toggle', desired: 'toggle', label: 'Toggle power' },
  { phrases: ['engines on', 'thrusters on'], actionName: 'v_power_toggle_thrusters', desired: 'on', label: 'Engines on', soundEvent: 'engines_toggle' },
  { phrases: ['engines off', 'thrusters off'], actionName: 'v_power_toggle_thrusters', desired: 'off', label: 'Engines off', soundEvent: 'engines_toggle' },
  { phrases: ['shields on'], actionName: 'v_power_toggle_shields', desired: 'on', label: 'Shields on', soundEvent: 'shields_toggle' },
  { phrases: ['shields off'], actionName: 'v_power_toggle_shields', desired: 'off', label: 'Shields off', soundEvent: 'shields_toggle' },
  { phrases: ['weapons on'], actionName: 'v_power_toggle_weapons', desired: 'on', label: 'Weapons on', soundEvent: 'weapons_toggle' },
  { phrases: ['weapons off'], actionName: 'v_power_toggle_weapons', desired: 'off', label: 'Weapons off', soundEvent: 'weapons_toggle' },
  { phrases: ['master mode scm', 'scm mode', 'combat mode', 'switch to scm'], actionName: 'v_master_mode_set_scm', desired: 'on', label: 'Master mode SCM', soundEvent: 'mode_combat' },
  { phrases: ['master mode nav', 'nav mode', 'navigation mode', 'switch to nav'], actionName: 'v_master_mode_set_nav', desired: 'on', label: 'Master mode NAV', soundEvent: 'mode_utility' },
  { phrases: ['stealth mode', 'master mode stealth'], actionName: 'v_master_mode_set_stealth', desired: 'on', label: 'Master mode stealth', soundEvent: 'mode_stealth' },
  { phrases: ['mining mode'], actionName: 'v_operator_mode_cycle_forward', desired: 'toggle', label: 'Mining mode', soundEvent: 'mode_mining' },
  { phrases: ['salvage mode'], actionName: 'v_operator_mode_cycle_forward', desired: 'toggle', label: 'Salvage mode', soundEvent: 'mode_salvage' },
  { phrases: ['scanning mode', 'scan mode', 'scanner mode'], actionName: 'v_operator_mode_cycle_forward', desired: 'toggle', label: 'Scanning mode' },
  { phrases: ['quantum mode', 'quantum navigation'], actionName: 'v_operator_mode_cycle_forward', desired: 'toggle', label: 'Quantum mode' },
  { phrases: ['open starmap', 'starmap', 'open map', 'mobiglas', 'mobiglass', 'comms'], actionName: 'mobiglas', desired: 'toggle', label: 'Open Starmap', soundEvent: 'starmap_open' },
  { phrases: ['vtol', 'toggle vtol'], actionName: 'v_vtol_toggle', desired: 'toggle', label: 'Toggle VTOL', soundEvent: 'vtol_toggle' },
  { phrases: ['couple', 'decouple', 'coupled', 'decoupled'], actionName: 'v_ifcs_vector_decoupling_toggle', desired: 'toggle', label: 'Coupled / Decoupled', soundEvent: 'decoupled_toggle' },
  { phrases: ['cruise control', 'cruise'], actionName: 'v_ifcs_cruise_control_toggle', desired: 'toggle', label: 'Cruise control', soundEvent: 'cruise_toggle' },
  { phrases: ['space brake', 'spacebrake'], actionName: 'v_ifcs_space_brake', desired: 'toggle', label: 'Space brake' },
  { phrases: ['esp', 'toggle esp'], actionName: 'v_ifcs_esp_toggle', desired: 'toggle', label: 'ESP' },
  { phrases: ['g safe', 'gsafe', 'g-safe'], actionName: 'v_ifcs_gsafe_toggle', desired: 'toggle', label: 'G-Safe' },
  { phrases: ['speed limiter', 'limiter'], actionName: 'v_ifcs_speed_limiter_toggle', desired: 'toggle', label: 'Speed limiter', soundEvent: 'speed_limiter' },
  { phrases: ['night vision', 'nvg'], actionName: 'v_light_amplification_toggle', desired: 'toggle', label: 'Night Vision' },
  { phrases: ['request docking', 'request landing', 'call atc', 'docking permission', 'docking clearance', 'call for landing', 'call for takeoff', 'request takeoff', 'request launch', 'request launch clearance', 'request takeoff clearance', 'takeoff', 'take off', 'launch', 'landing', 'atc takeoff', 'atc landing', 'ask for takeoff', 'ask for landing'], actionName: 'v_docking_request', desired: 'toggle', label: 'Request docking', soundEvent: 'docking_request' },
  { phrases: ['spool quantum', 'spool jump', 'spool drive', 'spool the jump drive', 'spool the drive', 'quantum spool', 'ready quantum'], actionName: 'v_quantum_spool', desired: 'on', label: 'Spool quantum', soundEvent: 'quantum_spool' },
  { phrases: ['engage jump', 'engage quantum', 'punch it', 'quantum jump', 'jump', 'make the jump', 'start the jump'], actionName: 'v_quantum_engage', desired: 'on', label: 'Engage quantum', soundEvent: 'quantum_engaged' },
  { phrases: ['cancel jump', 'abort jump', 'cancel quantum'], actionName: 'v_quantum_abort', desired: 'off', label: 'Cancel quantum' },
  { phrases: ['ping radar', 'radar ping', 'ping'], actionName: 'v_radar_ping', desired: 'toggle', label: 'Radar ping', soundEvent: 'radar_ping' },
  { phrases: ['toggle engines', 'engines', 'thrusters'], actionName: 'v_power_toggle_thrusters', desired: 'toggle', label: 'Toggle engines', soundEvent: 'engines_toggle' },
  { phrases: ['toggle shields'], actionName: 'v_power_toggle_shields', desired: 'toggle', label: 'Toggle shields', soundEvent: 'shields_toggle' },
  { phrases: ['toggle weapons'], actionName: 'v_power_toggle_weapons', desired: 'toggle', label: 'Toggle weapons', soundEvent: 'weapons_toggle' },
  { phrases: ['match target speed', 'match speed', 'match velocity'], actionName: 'v_ifcs_match_target_speed', desired: 'toggle', label: 'Match target speed', soundEvent: 'match_target_speed' },
  { phrases: ['gimbal mode', 'toggle gimbals', 'gimbals'], actionName: 'v_weapon_gimbal_cycle', desired: 'toggle', label: 'Gimbal mode', soundEvent: 'gimbal_mode' },
  { phrases: ['ship lock', 'lock ship', 'lock the ship'], actionName: 'v_toggle_all_doorlocks', desired: 'on', label: 'Ship lock', soundEvent: 'ship_lock' },
  { phrases: ['scan target', 'scan', 'scan that'], actionName: 'v_scan_target', desired: 'toggle', label: 'Scan target', soundEvent: 'scan_target' },
  { phrases: ['utility mode', 'nav utility'], actionName: 'v_master_mode_set_nav', desired: 'on', label: 'Utility mode', soundEvent: 'mode_utility' },
  { phrases: ['eject', 'eject eject', 'punch out'], actionName: 'v_eject', desired: 'toggle', label: 'Eject', soundEvent: 'eject_warning' },
  { phrases: ['self destruct', 'self-destruct'], actionName: 'v_self_destruct', desired: 'toggle', label: 'Self destruct', soundEvent: 'self_destruct' },
  { phrases: ['missile mode', 'missiles'], actionName: 'v_weapon_missile_mode', desired: 'toggle', label: 'Missile mode', soundEvent: 'mode_missile' },
  { phrases: ['fire missiles', 'launch missiles', 'fire missile'], actionName: 'v_weapon_launch_missile', desired: 'toggle', label: 'Fire missiles', soundEvent: 'fire_missiles' },
  { phrases: ['target nearest hostile', 'target hostile', 'nearest hostile'], actionName: 'v_target_cycle_hostile', desired: 'toggle', label: 'Target nearest hostile', soundEvent: 'target_nearest_hostile' },
  { phrases: ['target reticle', 'target under reticle', 'target that'], actionName: 'v_target_under_reticle', desired: 'toggle', label: 'Target reticle', soundEvent: 'target_reticle' },
  { phrases: ['cycle target', 'next target', 'target cycle'], actionName: 'v_target_cycle_all', desired: 'toggle', label: 'Cycle target', soundEvent: 'target_cycle' },
  { phrases: ['pin target', 'target pin'], actionName: 'v_target_pin', desired: 'toggle', label: 'Pin target', soundEvent: 'target_pin' },
  { phrases: ['power to shields', 'power shields'], actionName: 'power_allocate', desired: 'toggle', label: 'Power to shields', soundEvent: 'power_shields' },
  { phrases: ['power to weapons', 'power weapons'], actionName: 'power_allocate', desired: 'toggle', label: 'Power to weapons', soundEvent: 'power_weapons' },
  { phrases: ['power to engines', 'power engines'], actionName: 'power_allocate', desired: 'toggle', label: 'Power to engines', soundEvent: 'power_engines' },
  { phrases: ['shields front', 'front shields', 'focus front shields'], actionName: 'v_shield_focus_front', desired: 'toggle', label: 'Shield focus front', soundEvent: 'shield_focus_front' },
  { phrases: ['shields rear', 'rear shields', 'back shields', 'focus rear shields'], actionName: 'v_shield_focus_rear', desired: 'toggle', label: 'Shield focus rear', soundEvent: 'shield_focus_rear' },
  { phrases: ['reset shields', 'shield reset', 'balance shields'], actionName: 'v_shield_reset', desired: 'toggle', label: 'Shield reset', soundEvent: 'shield_reset' },
  { phrases: ['countermeasures', 'launch countermeasures', 'flares', 'noise'], actionName: 'v_weapon_countermeasure_burst', desired: 'toggle', label: 'Countermeasures', soundEvent: 'countermeasures' },
  { phrases: ['flashlight', 'toggle flashlight'], actionName: 'v_flashlight', desired: 'toggle', label: 'Flashlight', soundEvent: 'helmet_flashlight' },
  { phrases: ['helmet', 'toggle helmet', 'visor', 'toggle visor'], actionName: 'v_helmet_toggle', desired: 'toggle', label: 'Helmet', soundEvent: 'helmet_visor_toggle' },
  { phrases: ['medpen', 'med pen', 'use medpen'], actionName: 'v_medpen', desired: 'toggle', label: 'MedPen', soundEvent: 'helmet_medpen' },
  { phrases: ['status report', 'status', 'report'], query: 'status', label: 'Status report', soundEvent: 'status_report' },
  { phrases: ['fuel check', 'fuel status', 'fuel'], query: 'fuel', label: 'Fuel check' },
  { phrases: ['shield status', 'shields', 'shield check', 'give me shield status', 'how are the shields looking', 'how are the shields', 'shields looking'], query: 'shields', label: 'Shield status' },
  { phrases: ['crime stat', 'crimestat', 'wanted level'], query: 'crimestat', label: 'CrimeStat' },
  { phrases: ['vitals', 'health check', 'how am i'], query: 'vitals', label: 'Vitals' },
  { phrases: ['quantum status', 'quantum check', 'jump status'], query: 'quantum', label: 'Quantum status' },
  { phrases: ['where am i', 'location', 'current location'], query: 'location', label: 'Location' },
  { phrases: ['contract', 'mission', 'current contract'], query: 'contract', label: 'Contract' },
  { phrases: ['next stop', 'itinerary', 'next waypoint'], query: 'itinerary', label: 'Next stop', soundEvent: 'itinerary_next' }
]

export function normalizeSpeech(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function stripKeyphrase(utterance: string, keyphrase: string): { matched: boolean; rest: string } {
  const spoken = normalizeSpeech(utterance)
  const wake = normalizeSpeech(keyphrase)
  if (!wake) return { matched: true, rest: spoken }
  const phonetic = matchWakePrefix(utterance, keyphrase)
  if (phonetic.matched) return { matched: true, rest: phonetic.rest }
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
  if (spec.query) return { kind: 'query', phrase, query: spec.query, label: spec.label, soundEvent: spec.soundEvent }
  return {
    kind: 'action',
    phrase,
    actionName: spec.actionName,
    desired: spec.desired,
    label: spec.label,
    soundEvent: spec.soundEvent
  }
}

export function parseCommand(
  utterance: string,
  keyphrase: string,
  requireKeyphrase: boolean,
  options?: { armed?: boolean; learnedPhrases?: LearnedPhrase[]; skipLearned?: boolean }
): ParsedCommand | null {
  const spoken = normalizeSpeech(utterance)
  if (!options?.skipLearned && options?.learnedPhrases?.length) {
    const mapped = learnedCommandFor(utterance, keyphrase, options.learnedPhrases)
    if (mapped) return parseCommand(mapped, keyphrase, false, { ...options, skipLearned: true })
  }
  if (options?.armed) {
    if (isMarkExecute(spoken) || isMarkExecute(stripKeyphrase(utterance, keyphrase).rest)) {
      return { kind: 'companion', phrase: spoken, companion: 'wake', label: 'Mark execute', soundEvent: 'mark_executed' }
    }
    if (isMarkCancel(spoken) || isMarkCancel(stripKeyphrase(utterance, keyphrase).rest)) {
      return { kind: 'companion', phrase: spoken, companion: 'wake', label: 'Mark cancel', soundEvent: 'mark_canceled' }
    }
  }

  const stripped = stripKeyphrase(utterance, keyphrase)
  if (requireKeyphrase && !stripped.matched && !options?.armed) return null
  const rest = stripped.matched ? stripped.rest : spoken
  if (!rest) return { kind: 'companion', phrase: '', companion: 'wake', label: 'Wake', soundEvent: 'wake_summon' }

  const bridge = matchBridgeVoice(rest)
  if (bridge) {
    return {
      kind: 'action',
      phrase: rest,
      actionName: bridge.actionName,
      desired: 'on',
      label: bridge.label,
      soundEvent: bridge.soundEvent,
      bridgeMode: bridge.mode
    }
  }

  if (/^(quiet|be quiet|silence)$/.test(rest)) {
    return { kind: 'companion', phrase: rest, companion: 'quiet', label: 'Quiet', soundEvent: 'quiet_mode' }
  }
  if (/^(talk to me|resume chatter|chat with me)$/.test(rest)) {
    return { kind: 'companion', phrase: rest, companion: 'chatter_resume', label: 'Talk to me', soundEvent: 'chatter_resume' }
  }

  const mark = stripOnMyMark(rest)
  if (mark.armed) {
    const inner = parseCommand(mark.rest, keyphrase, false)
    if (!inner || inner.kind === 'unknown') return { kind: 'unknown', phrase: rest }
    return { kind: 'arm', phrase: rest, label: inner.label ?? mark.rest, soundEvent: 'mark_armed', armedCommand: inner }
  }

  const power = parsePowerIntent(rest)
  if (power) {
    return {
      kind: 'action',
      phrase: rest,
      actionName: 'power_allocate',
      label: power.kind === 'balance' ? 'Balance power' : `Power ${power.kind} ${power.system ?? ''}`.trim(),
      power,
      soundEvent: power.kind === 'balance' ? 'power_reset' : power.system === 'shields' ? 'power_shields' : power.system === 'engines' ? 'power_engines' : power.system === 'weapons' ? 'power_weapons' : 'ack_generic'
    }
  }

  const ranked = COMMAND_CATALOG.flatMap((spec) => spec.phrases.map((phrase) => ({ spec, phrase: normalizeSpeech(phrase) })))
    .sort((a, b) => b.phrase.length - a.phrase.length)

  for (const entry of ranked) {
    if (rest === entry.phrase) return commandFromSpec(entry.spec, rest)
  }

  const spokenTokens = stripFillers(tokenizeCommand(rest))
  if (!spokenTokens.length) return { kind: 'unknown', phrase: rest }

  const intent = matchKeywordIntent(spokenTokens)
  if (intent) return commandFromSpec(intent, rest)

  let best: { spec: CommandSpec; score: number; phrase: string } | null = null
  for (const entry of ranked) {
    const phraseTokens = stripFillers(tokenizeCommand(entry.phrase))
    if (!phraseTokens.length) continue
    const score = Math.max(tokenScore(spokenTokens, phraseTokens), keywordScore(spokenTokens, phraseTokens) * 0.92)
    if (!best || score > best.score || (score === best.score && entry.phrase.length > best.phrase.length)) {
      best = { spec: entry.spec, score, phrase: entry.phrase }
    }
  }
  if (best && best.score >= 0.74) return commandFromSpec(best.spec, rest)
  if (best && best.score >= 0.32) {
    return { kind: 'unknown', phrase: rest, suggestion: best.spec.label, label: best.spec.label }
  }

  return { kind: 'unknown', phrase: rest }
}

function hasToken(tokens: string[], ...words: string[]): boolean {
  return words.some((word) => tokens.includes(word))
}

function matchKeywordIntent(tokens: string[]): CommandSpec | null {
  if (hasToken(tokens, 'missile', 'missiles')) return null
  if (hasToken(tokens, 'takeoff', 'launch', 'departure') || (hasToken(tokens, 'take') && hasToken(tokens, 'off'))) {
    return COMMAND_CATALOG.find((spec) => spec.actionName === 'v_docking_request') ?? null
  }
  if (hasToken(tokens, 'landing') && !hasToken(tokens, 'gear')) {
    return COMMAND_CATALOG.find((spec) => spec.actionName === 'v_docking_request') ?? null
  }
  if (hasToken(tokens, 'gear', 'wheels')) {
    if (hasToken(tokens, 'up', 'raise', 'retract', 'stow')) {
      return COMMAND_CATALOG.find((spec) => spec.label === 'Landing gear up') ?? null
    }
    if (hasToken(tokens, 'down', 'lower', 'deploy', 'drop')) {
      return COMMAND_CATALOG.find((spec) => spec.label === 'Landing gear down') ?? null
    }
  }
  if (hasToken(tokens, 'doors')) {
    if (hasToken(tokens, 'open', 'pop')) return COMMAND_CATALOG.find((spec) => spec.label === 'Open doors') ?? null
    if (hasToken(tokens, 'close', 'shut', 'closed')) return COMMAND_CATALOG.find((spec) => spec.label === 'Close doors') ?? null
  }
  if (hasToken(tokens, 'lights', 'headlights')) {
    if (hasToken(tokens, 'on')) return COMMAND_CATALOG.find((spec) => spec.label === 'Lights on') ?? null
    if (hasToken(tokens, 'off')) return COMMAND_CATALOG.find((spec) => spec.label === 'Lights off') ?? null
  }
  return null
}

export function grammarPhrases(keyphrase: string, armed = false): string[] {
  const wake = keyphrase.trim() || 'Netty'
  const wakes = [...new Set([wake, ...wakeAliases(wake)])]
  const phrases = new Set<string>()
  for (const alias of wakes) phrases.add(alias)
  if (armed) {
    for (const phrase of ['mark', 'go', 'execute', 'do it', 'now', 'cancel', 'stand down', 'belay that', 'abort']) {
      phrases.add(phrase)
      for (const alias of wakes) phrases.add(`${alias} ${phrase}`)
    }
  }
  for (const spec of COMMAND_CATALOG) {
    for (const phrase of spec.phrases) {
      phrases.add(phrase)
      for (const alias of wakes) {
        phrases.add(`${alias} ${phrase}`)
        phrases.add(`${alias}, ${phrase}`)
      }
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
    'pop the doors',
    'quiet',
    'talk to me',
    'status report',
    'next stop',
    'flashlight',
    'helmet',
    'medpen',
    'jump on my mark',
    'drop gear on my mark',
    'gear up on my mark',
    'combat mode on my mark',
    'stealth mode on my mark',
    'fire missiles on my mark',
    'open doors on my mark',
    'request landing on my mark'
  ]) {
    phrases.add(extra)
    for (const alias of wakes) phrases.add(`${alias} ${extra}`)
  }
  for (const spec of COMMAND_CATALOG) {
    phrases.add(`${spec.phrases[0]} on my mark`)
    for (const alias of wakes) phrases.add(`${alias} ${spec.phrases[0]} on my mark`)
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
