import type { CopilotState, ParsedCommand, StatusQuery, TriggerableAction } from '../types'

export interface CommandSpec {
  phrases: string[]
  actionName?: string
  query?: StatusQuery
  desired?: 'on' | 'off' | 'toggle'
  label: string
}

export const COMMAND_CATALOG: CommandSpec[] = [
  { phrases: ['landing gear up', 'gear up', 'raise gear', 'retract gear'], actionName: 'v_toggle_landing_system', desired: 'off', label: 'Landing gear up' },
  { phrases: ['landing gear down', 'gear down', 'lower gear', 'deploy gear'], actionName: 'v_toggle_landing_system', desired: 'on', label: 'Landing gear down' },
  { phrases: ['landing gear', 'toggle gear', 'toggle landing gear'], actionName: 'v_toggle_landing_system', desired: 'toggle', label: 'Toggle landing gear' },
  { phrases: ['lights on', 'exterior lights on', 'headlights on'], actionName: 'v_lights', desired: 'on', label: 'Lights on' },
  { phrases: ['lights off', 'exterior lights off', 'headlights off'], actionName: 'v_lights', desired: 'off', label: 'Lights off' },
  { phrases: ['toggle lights', 'lights'], actionName: 'v_lights', desired: 'toggle', label: 'Toggle lights' },
  { phrases: ['open doors', 'doors open'], actionName: 'v_toggle_all_doors', desired: 'on', label: 'Open doors' },
  { phrases: ['close doors', 'doors close', 'doors closed'], actionName: 'v_toggle_all_doors', desired: 'off', label: 'Close doors' },
  { phrases: ['toggle doors', 'doors'], actionName: 'v_toggle_all_doors', desired: 'toggle', label: 'Toggle doors' },
  { phrases: ['power on', 'ship power on'], actionName: 'v_power_toggle', desired: 'on', label: 'Power on' },
  { phrases: ['power off', 'ship power off'], actionName: 'v_power_toggle', desired: 'off', label: 'Power off' },
  { phrases: ['toggle power', 'power'], actionName: 'v_power_toggle', desired: 'toggle', label: 'Toggle power' },
  { phrases: ['master mode scm', 'scm mode', 'combat mode', 'switch to scm'], actionName: 'v_master_mode_set_scm', desired: 'on', label: 'Master mode SCM' },
  { phrases: ['master mode nav', 'nav mode', 'navigation mode', 'switch to nav'], actionName: 'v_master_mode_set_nav', desired: 'on', label: 'Master mode NAV' },
  { phrases: ['stealth mode', 'master mode stealth'], actionName: 'v_master_mode_set_stealth', desired: 'on', label: 'Master mode stealth' },
  { phrases: ['mining mode'], actionName: 'v_operator_mode_cycle_forward', desired: 'toggle', label: 'Mining mode' },
  { phrases: ['salvage mode'], actionName: 'v_operator_mode_cycle_forward', desired: 'toggle', label: 'Salvage mode' },
  { phrases: ['scanning mode', 'scan mode'], actionName: 'v_operator_mode_cycle_forward', desired: 'toggle', label: 'Scanning mode' },
  { phrases: ['quantum mode', 'quantum navigation'], actionName: 'v_operator_mode_cycle_forward', desired: 'toggle', label: 'Quantum mode' },
  { phrases: ['open starmap', 'starmap'], actionName: 'mobiglas', desired: 'toggle', label: 'Open Starmap' },
  { phrases: ['vtol', 'toggle vtol'], actionName: 'v_vtol_toggle', desired: 'toggle', label: 'Toggle VTOL' },
  { phrases: ['status report', 'status', 'report'], query: 'status', label: 'Status report' },
  { phrases: ['fuel check', 'fuel status', 'fuel'], query: 'fuel', label: 'Fuel check' },
  { phrases: ['shield status', 'shields', 'shield check'], query: 'shields', label: 'Shield status' },
  { phrases: ['crime stat', 'crimestat', 'wanted level'], query: 'crimestat', label: 'CrimeStat' },
  { phrases: ['vitals', 'health check', 'how am i'], query: 'vitals', label: 'Vitals' },
  { phrases: ['quantum status', 'quantum check', 'jump status'], query: 'quantum', label: 'Quantum status' },
  { phrases: ['where am i', 'location', 'current location'], query: 'location', label: 'Location' }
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

export function parseCommand(utterance: string, keyphrase: string, requireKeyphrase: boolean): ParsedCommand | null {
  const spoken = normalizeSpeech(utterance)
  const stripped = stripKeyphrase(utterance, keyphrase)
  if (requireKeyphrase && !stripped.matched) return null
  const rest = stripped.matched ? stripped.rest : spoken
  if (!rest) return { kind: 'unknown', phrase: '' }

  const ranked = COMMAND_CATALOG.flatMap((spec) => spec.phrases.map((phrase) => ({ spec, phrase: normalizeSpeech(phrase) })))
    .sort((a, b) => b.phrase.length - a.phrase.length)

  for (const entry of ranked) {
    if (rest === entry.phrase) {
      if (entry.spec.query) {
        return { kind: 'query', phrase: rest, query: entry.spec.query }
      }
      return {
        kind: 'action',
        phrase: rest,
        actionName: entry.spec.actionName,
        desired: entry.spec.desired,
        label: entry.spec.label
      }
    }
  }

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
  return requested
}

export function operatorModeForLabel(label: string | undefined): SimulatorOperator | null {
  if (!label) return null
  if (/mining/i.test(label)) return 'MINING'
  if (/salvage/i.test(label)) return 'SALVAGE'
  if (/scan/i.test(label)) return 'SCANNING'
  if (/quantum/i.test(label)) return 'QUANTUM_NAVIGATION'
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
  }
}

function faceLabelSafe(index: number, count: number): string {
  if (count <= 1) return 'Bubble'
  if (count === 2) return index === 0 ? 'Front' : 'Rear'
  return ['Front', 'Rear', 'Left', 'Right'][index] ?? `Face ${index + 1}`
}
