import type { BridgeModeId, CopilotState } from './types'
import { normalizeLocomotion, normalizeMasterMode, normalizeOperatorMode } from './master-mode'

export { normalizeMasterMode }

export const BRIDGE_SLOTS = [
  'topLeft',
  'topCenter',
  'topRight',
  'bottom',
  'left1',
  'left2',
  'left3',
  'left4',
  'right1',
  'right2',
  'right3',
  'right4'
] as const

export type BridgeSlot = (typeof BRIDGE_SLOTS)[number]
export type { BridgeModeId }

export interface BridgePanel {
  id: string
  title: string
}

export interface BridgeMode {
  id: BridgeModeId
  label: string
  group: 'ship' | 'ground'
  slots: Record<BridgeSlot, BridgePanel>
}

const panel = (id: string, title: string): BridgePanel => ({ id, title })

export const BRIDGE_MODES: BridgeMode[] = [
  {
    id: 'ship',
    label: 'SHIP',
    group: 'ship',
    slots: {
      topLeft: panel('power', 'Power Allocation'),
      topCenter: panel('hull', 'Ship Overview'),
      topRight: panel('shields', 'Shields'),
      bottom: panel('actions', 'Ship Controls'),
      left1: panel('flight', 'Flight'),
      left2: panel('vitals', 'Pilot Vitals'),
      left3: panel('contract', 'Contracts'),
      left4: panel('location', 'Location'),
      right1: panel('fuel', 'Fuel'),
      right2: panel('systems', 'Ship Systems'),
      right3: panel('contract', 'Contracts'),
      right4: panel('voice-feed', 'Event / Voice Feed')
    }
  },
  {
    id: 'nav',
    label: 'NAV',
    group: 'ship',
    slots: {
      topLeft: panel('quantum', 'Quantum Drive & ETA'),
      topCenter: panel('fuel', 'Ship Vitals / Fuel'),
      topRight: panel('flight', 'Nav Telemetry'),
      bottom: panel('actions', 'Nav Switchboard'),
      left1: panel('itinerary', 'Route / Itinerary'),
      left2: panel('contract', 'Contracts'),
      left3: panel('crimestat', 'CrimeStat'),
      left4: panel('location', 'Location / Env'),
      right1: panel('power', 'Nav Power'),
      right2: panel('docking', 'Docking / Landing'),
      right3: panel('command-deck', 'Netty Quick Commands'),
      right4: panel('voice-feed', 'Event / Voice Feed')
    }
  },
  {
    id: 'scm-flight',
    label: 'SCM Flight',
    group: 'ship',
    slots: {
      topLeft: panel('power', 'Power Triangle'),
      topCenter: panel('hull', 'Hull'),
      topRight: panel('shields', 'Shields'),
      bottom: panel('actions', 'Landing / VTOL / Lights / ATC'),
      left1: panel('flight', 'Speed / Attitude / G'),
      left2: panel('itinerary', 'Itinerary'),
      left3: panel('contract', 'Contracts'),
      left4: panel('crimestat', 'CrimeStat'),
      right1: panel('fuel', 'Fuel'),
      right2: panel('quantum', 'Quantum'),
      right3: panel('vitals', 'Vitals'),
      right4: panel('voice-feed', 'Systems / Voice Feed')
    }
  },
  {
    id: 'scm-combat',
    label: 'SCM Combat',
    group: 'ship',
    slots: {
      topLeft: panel('power', 'Combat Power'),
      topCenter: panel('hull', 'Hull Integrity'),
      topRight: panel('shields', 'Shield Faces'),
      bottom: panel('actions', 'Combat Switchboard'),
      left1: panel('weapons', 'Weapons & Capacitors'),
      left2: panel('threat', 'Countermeasures / Missile Alert'),
      left3: panel('reflex', 'Co-Pilot Reflex'),
      left4: panel('flight', 'Target / Radar'),
      right1: panel('fuel', 'Fuel'),
      right2: panel('vitals', 'Vitals'),
      right3: panel('crimestat', 'CrimeStat'),
      right4: panel('voice-feed', 'Event / Voice Feed')
    }
  },
  {
    id: 'mining',
    label: 'Mining',
    group: 'ship',
    slots: {
      topLeft: panel('power', 'Power Triangle'),
      topCenter: panel('hull', 'Hull'),
      topRight: panel('shields', 'Shield Faces'),
      bottom: panel('actions', 'Mining Switchboard'),
      left1: panel('run-mining', 'Mining Run Tracker'),
      left2: panel('run-mining', 'Ore / Cargo Log'),
      left3: panel('run-mining', 'Rock Notes'),
      left4: panel('contract', 'Contracts'),
      right1: panel('location', 'Location / Env'),
      right2: panel('fuel', 'Fuel'),
      right3: panel('flight', 'Flight'),
      right4: panel('voice-feed', 'Event / Voice Feed')
    }
  },
  {
    id: 'salvage',
    label: 'Salvage',
    group: 'ship',
    slots: {
      topLeft: panel('power', 'Power Triangle'),
      topCenter: panel('hull', 'Hull'),
      topRight: panel('shields', 'Shield Faces'),
      bottom: panel('actions', 'Salvage Switchboard'),
      left1: panel('run-salvage', 'Salvage Run Tracker'),
      left2: panel('run-salvage', 'RMC / CM Log'),
      left3: panel('scanner', 'Scanner / Structural'),
      left4: panel('contract', 'Contracts'),
      right1: panel('itinerary', 'Itinerary'),
      right2: panel('fuel', 'Fuel'),
      right3: panel('location', 'Location / Env'),
      right4: panel('voice-feed', 'Event / Voice Feed')
    }
  },
  {
    id: 'cargo',
    label: 'Cargo',
    group: 'ship',
    slots: {
      topLeft: panel('power', 'Power Triangle'),
      topCenter: panel('hull', 'Hull'),
      topRight: panel('shields', 'Shield Faces'),
      bottom: panel('actions', 'Cargo & Docking Switchboard'),
      left1: panel('run-cargo', 'Cargo Run Tracker'),
      left2: panel('contract', 'Hauling Contracts'),
      left3: panel('itinerary', 'Route & Itinerary'),
      left4: panel('docking', 'Docking / ATC'),
      right1: panel('crimestat', 'CrimeStat / Security'),
      right2: panel('fuel', 'Fuel'),
      right3: panel('location', 'Location / Env'),
      right4: panel('voice-feed', 'Event / Voice Feed')
    }
  },
  {
    id: 'on-foot',
    label: 'On-Foot',
    group: 'ground',
    slots: {
      topLeft: panel('vitals', 'Suit Vitals'),
      topCenter: panel('oxygen', 'Oxygen & Suit Power'),
      topRight: panel('comms', 'Helmet Comms'),
      bottom: panel('actions', 'On-Foot Quick Actions'),
      left1: panel('contract', 'Active Contracts'),
      left2: panel('itinerary', 'Itinerary / Location'),
      left3: panel('crimestat', 'CrimeStat'),
      left4: panel('location', 'Location / Env'),
      right1: panel('loadout', 'Loadout / Inventory'),
      right2: panel('reflex', 'Medpen Reflex'),
      right3: panel('docking', 'Transit'),
      right4: panel('voice-feed', 'Event / Voice Feed')
    }
  },
  {
    id: 'fps-combat',
    label: 'FPS Combat',
    group: 'ground',
    slots: {
      topLeft: panel('vitals', 'Vitals & Trauma'),
      topCenter: panel('oxygen', 'Suit Integrity & Oxygen'),
      topRight: panel('weapons', 'Weapon / Ammo'),
      bottom: panel('actions', 'Medpen & Tactical Switchboard'),
      left1: panel('reflex', 'Medpen Reflex'),
      left2: panel('threat', 'Helmet Threat Radar'),
      left3: panel('comms', 'Tactical Comms'),
      left4: panel('crimestat', 'CrimeStat'),
      right1: panel('loadout', 'Loadout'),
      right2: panel('location', 'Location'),
      right3: panel('contract', 'Contracts'),
      right4: panel('voice-feed', 'Event / Voice Feed')
    }
  }
]

export function bridgeModeById(id: string): BridgeMode {
  return BRIDGE_MODES.find((mode) => mode.id === id) ?? BRIDGE_MODES.find((mode) => mode.id === 'ship') ?? BRIDGE_MODES[0]
}

export interface BridgeModeDecision {
  mode: BridgeModeId
  rawMasterMode: string | null
  normalizedMasterMode: string | null
  source: 'auto' | 'manual'
  reason: string
  logLine: string
}

function combatIndicators(state: CopilotState): boolean {
  const operator = normalizeOperatorMode(state.operatorMode)
  if (operator === 'COMBAT' || operator === 'MISSILE') return true
  return state.annunciators.some((light) => light.id === 'misl' && (light.severity === 'warning' || light.severity === 'caution'))
}

function quantumBusy(state: CopilotState): boolean {
  const quantum = state.quantum?.state
  return quantum === 'ALIGNING' || quantum === 'TRAVELING' || state.operatorMode === 'QUANTUM_NAVIGATION' || normalizeOperatorMode(state.operatorMode) === 'QUANTUM_NAVIGATION'
}

export function deriveBridgeMode(state: CopilotState | null, options?: { combatPinned?: boolean; fpsPinned?: boolean }): BridgeModeId {
  return decideBridgeMode(state, { autoSwitch: true, ...options }).mode
}

export function decideBridgeMode(
  state: CopilotState | null,
  options: { autoSwitch: boolean; pinnedMode?: BridgeModeId | string | null; combatPinned?: boolean; fpsPinned?: boolean }
): BridgeModeDecision {
  const rawMasterMode = state?.flight?.masterModeRaw ?? state?.flight?.masterMode ?? null
  const normalizedMasterMode = normalizeMasterMode(state?.flight?.masterMode ?? rawMasterMode)
  if (!options.autoSwitch) {
    const mode = (options.pinnedMode as BridgeModeId) || 'ship'
    return finishDecision(mode, rawMasterMode, normalizedMasterMode, 'manual', `pinned ${mode}`)
  }
  if (!state) return finishDecision('ship', rawMasterMode, normalizedMasterMode, 'auto', 'no telemetry')

  const locomotion = normalizeLocomotion(state.locomotion)
  const operator = normalizeOperatorMode(state.operatorMode)
  if (state.context === 'on-foot' || locomotion === 'ON_FOOT' || locomotion === 'EVA') {
    const fps = options.fpsPinned || operator === 'COMBAT'
    return finishDecision(fps ? 'fps-combat' : 'on-foot', rawMasterMode, normalizedMasterMode, 'auto', fps ? 'on foot combat' : 'on foot')
  }
  if (operator === 'MINING') return finishDecision('mining', rawMasterMode, normalizedMasterMode, 'auto', 'operator mining')
  if (operator === 'SALVAGE') return finishDecision('salvage', rawMasterMode, normalizedMasterMode, 'auto', 'operator salvage')
  if (quantumBusy(state)) {
    return finishDecision('nav', rawMasterMode, normalizedMasterMode, 'auto', 'quantum spool or travel')
  }
  if (normalizedMasterMode === 'NAVIGATION') return finishDecision('nav', rawMasterMode, normalizedMasterMode, 'auto', 'master mode NAV')
  if (options.combatPinned || combatIndicators(state)) {
    return finishDecision('scm-combat', rawMasterMode, normalizedMasterMode, 'auto', options.combatPinned ? 'combat sub-mode pinned' : 'combat indicators')
  }
  if (normalizedMasterMode === 'SCM' && state.flight?.landed) {
    return finishDecision('ship', rawMasterMode, normalizedMasterMode, 'auto', 'landed idle in SCM')
  }
  if (normalizedMasterMode === 'SCM' || normalizedMasterMode === 'STEALTH') {
    return finishDecision('scm-flight', rawMasterMode, normalizedMasterMode, 'auto', `master mode ${normalizedMasterMode}`)
  }
  if (state.flight?.landed) return finishDecision('ship', rawMasterMode, normalizedMasterMode, 'auto', 'landed idle')
  return finishDecision('scm-flight', rawMasterMode, normalizedMasterMode, 'auto', 'default SCM flight')
}

function finishDecision(
  mode: BridgeModeId,
  rawMasterMode: string | null,
  normalizedMasterMode: string | null,
  source: 'auto' | 'manual',
  reason: string
): BridgeModeDecision {
  return {
    mode,
    rawMasterMode,
    normalizedMasterMode,
    source,
    reason,
    logLine: `Mode ${mode} · ${source} · raw masterMode=${rawMasterMode ?? 'none'} · normalized=${normalizedMasterMode ?? 'none'} · ${reason}`
  }
}

export const BRIDGE_VOICE: Array<{ phrases: string[]; mode: BridgeModeId; actionName?: string; label: string; soundEvent: string }> = [
  { phrases: ['ship mode', 'overview mode', 'bridge overview'], mode: 'ship', label: 'Ship bridge', soundEvent: 'mode_utility' },
  { phrases: ['nav mode', 'navigation mode', 'master mode nav'], mode: 'nav', actionName: 'v_master_mode_set_nav', label: 'NAV bridge', soundEvent: 'mode_utility' },
  { phrases: ['flight mode', 'scm flight', 'scm mode'], mode: 'scm-flight', actionName: 'v_master_mode_set_scm', label: 'SCM Flight bridge', soundEvent: 'mode_combat' },
  { phrases: ['combat mode', 'scm combat'], mode: 'scm-combat', actionName: 'v_master_mode_set_scm', label: 'SCM Combat bridge', soundEvent: 'mode_combat' },
  { phrases: ['mining mode'], mode: 'mining', label: 'Mining bridge', soundEvent: 'mode_mining' },
  { phrases: ['salvage mode'], mode: 'salvage', label: 'Salvage bridge', soundEvent: 'mode_utility' },
  { phrases: ['cargo mode', 'hauling mode'], mode: 'cargo', label: 'Cargo bridge', soundEvent: 'mode_utility' },
  { phrases: ['on foot mode', 'on-foot mode', 'eva mode'], mode: 'on-foot', label: 'On-Foot bridge', soundEvent: 'mode_utility' },
  { phrases: ['fps combat mode', 'fps mode', 'ground combat mode'], mode: 'fps-combat', label: 'FPS Combat bridge', soundEvent: 'mode_combat' }
]

export function matchBridgeVoice(rest: string): (typeof BRIDGE_VOICE)[number] | null {
  const spoken = rest.trim().toLowerCase()
  const ranked = BRIDGE_VOICE.flatMap((entry) => entry.phrases.map((phrase) => ({ entry, phrase }))).sort((a, b) => b.phrase.length - a.phrase.length)
  return ranked.find((item) => spoken === item.phrase || spoken.includes(item.phrase))?.entry ?? null
}

export interface SwitchButton {
  label: string
  action?: string
  command?: string
  reflexCycle?: boolean
}

export const SHIP_SWITCHBOARDS: Record<Exclude<BridgeModeId, 'on-foot' | 'fps-combat'>, SwitchButton[]> = {
  ship: [
    { label: 'GEAR', action: 'v_toggle_landing_system' },
    { label: 'VTOL', action: 'v_vtol_toggle' },
    { label: 'LIGHTS', action: 'v_lights' },
    { label: 'DOORS', action: 'v_toggle_all_doors' },
    { label: 'LOCKS', action: 'v_toggle_all_doorlocks' },
    { label: 'DOCKING', action: 'v_docking_request' }
  ],
  nav: [
    { label: 'GEAR', action: 'v_toggle_landing_system' },
    { label: 'DOORS', action: 'v_toggle_all_doors' },
    { label: 'DOCKING', action: 'v_docking_request' },
    { label: 'LIGHTS', action: 'v_lights' },
    { label: 'STARMAP', action: 'mobiglas' },
    { label: 'PING', action: 'v_radar_ping' }
  ],
  'scm-flight': [
    { label: 'GEAR', action: 'v_toggle_landing_system' },
    { label: 'VTOL', action: 'v_vtol_toggle' },
    { label: 'LIGHTS', action: 'v_lights' },
    { label: 'COUPLED', action: 'v_ifcs_vector_decoupling_toggle' },
    { label: 'CRUISE', action: 'v_ifcs_cruise_control_toggle' },
    { label: 'LIMITER', action: 'v_ifcs_speed_limiter_toggle' },
    { label: 'DOORS', action: 'v_toggle_all_doors' },
    { label: 'PING', action: 'v_radar_ping' }
  ],
  'scm-combat': [
    { label: 'DECOY', action: 'v_weapon_countermeasure_burst' },
    { label: 'NOISE', action: 'v_weapon_countermeasure_burst' },
    { label: 'MAX SHLD', command: 'power to shields' },
    { label: 'MAX WPN', command: 'power to weapons' },
    { label: 'MAX ENG', command: 'power to engines' },
    { label: 'BALANCE', command: 'balance power' },
    { label: 'COUPLED', action: 'v_ifcs_vector_decoupling_toggle' },
    { label: 'PING', action: 'v_radar_ping' }
  ],
  mining: [
    { label: 'GEAR', action: 'v_toggle_landing_system' },
    { label: 'LIGHTS', action: 'v_lights' },
    { label: 'VTOL', action: 'v_vtol_toggle' },
    { label: 'COUPLED', action: 'v_ifcs_vector_decoupling_toggle' },
    { label: 'PING', action: 'v_radar_ping' },
    { label: 'DOORS', action: 'v_toggle_all_doors' }
  ],
  salvage: [
    { label: 'GEAR', action: 'v_toggle_landing_system' },
    { label: 'LIGHTS', action: 'v_lights' },
    { label: 'VTOL', action: 'v_vtol_toggle' },
    { label: 'COUPLED', action: 'v_ifcs_vector_decoupling_toggle' },
    { label: 'PING', action: 'v_radar_ping' },
    { label: 'DOORS', action: 'v_toggle_all_doors' }
  ],
  cargo: [
    { label: 'GEAR', action: 'v_toggle_landing_system' },
    { label: 'DOORS', action: 'v_toggle_all_doors' },
    { label: 'LOCKS', action: 'v_toggle_all_doorlocks' },
    { label: 'DOCKING', action: 'v_docking_request' },
    { label: 'LIGHTS', action: 'v_lights' },
    { label: 'VTOL', action: 'v_vtol_toggle' },
    { label: 'STARMAP', action: 'mobiglas' },
    { label: 'PING', action: 'v_radar_ping' }
  ]
}

export const GROUND_SWITCHBOARDS: Record<'on-foot' | 'fps-combat', SwitchButton[]> = {
  'on-foot': [
    { label: 'MEDPEN', action: 'v_medpen' },
    { label: 'FLASHLIGHT', action: 'v_flashlight' },
    { label: 'HELMET', action: 'v_helmet_toggle' },
    { label: 'MOBIGLAS', action: 'mobiglas' },
    { label: 'STARMAP', action: 'mobiglas' },
    { label: 'PING', action: 'v_radar_ping' }
  ],
  'fps-combat': [
    { label: 'MEDPEN', action: 'v_medpen' },
    { label: 'FLASHLIGHT', action: 'v_flashlight' },
    { label: 'HELMET', action: 'v_helmet_toggle' },
    { label: 'STARMAP', action: 'mobiglas' },
    { label: 'MOBIGLAS', action: 'mobiglas' },
    { label: 'REFLEX', reflexCycle: true }
  ]
}

export const QUICK_COMMANDS = ['Shield Status', 'Landing Gear', 'Quantum Ready', 'Balance Power', 'Max Shields', 'On My Mark']

export function switchboardFor(mode: BridgeModeId): SwitchButton[] {
  if (mode === 'on-foot' || mode === 'fps-combat') return GROUND_SWITCHBOARDS[mode]
  return SHIP_SWITCHBOARDS[mode]
}

export function isGroundBridge(mode: BridgeModeId): boolean {
  return mode === 'on-foot' || mode === 'fps-combat'
}
