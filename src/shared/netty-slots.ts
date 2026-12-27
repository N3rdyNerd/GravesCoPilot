export const NETTY_SLOTS = [
  'startup_greeting',
  'power_on',
  'power_off',
  'engines_toggle',
  'shields_toggle',
  'weapons_toggle',
  'gear_up',
  'gear_down',
  'vtol_toggle',
  'decoupled_toggle',
  'cruise_toggle',
  'speed_limiter',
  'match_target_speed',
  'gimbal_mode',
  'docking_request',
  'doors_toggle',
  'ship_lock',
  'lights_toggle',
  'radar_ping',
  'scan_target',
  'mode_utility',
  'eject_warning',
  'self_destruct',
  'mode_combat',
  'mode_stealth',
  'mode_missile',
  'fire_missiles',
  'target_nearest_hostile',
  'target_reticle',
  'target_cycle',
  'target_pin',
  'power_shields',
  'power_weapons',
  'power_engines',
  'power_reset',
  'shield_focus_front',
  'shield_focus_rear',
  'shield_reset',
  'countermeasures',
  'quantum_spool',
  'quantum_engaged',
  'quantum_eta_long',
  'quantum_eta_5m',
  'quantum_eta_3m',
  'quantum_eta_2m',
  'quantum_eta_1m',
  'quantum_eta_30s',
  'quantum_eta_10s',
  'quantum_arrived',
  'quantum_interdicted',
  'mark_armed',
  'mark_executed',
  'mark_canceled',
  'helmet_on_foot',
  'helmet_eva',
  'helmet_seated',
  'helmet_health_low',
  'helmet_health_critical',
  'helmet_medpen',
  'helmet_flashlight',
  'helmet_visor_toggle',
  'helmet_temp_hot',
  'helmet_temp_cold',
  'helmet_hydration_low',
  'helmet_hostile_contact',
  'armistice_enter',
  'armistice_leave',
  'crimestat_alert',
  'contract_update',
  'shields_low',
  'shields_down',
  'hull_critical',
  'oxygen_low',
  'radiation_high',
  'high_g',
  'missile_lock',
  'fuel_low',
  'wake_summon',
  'ack_generic',
  'status_report',
  'itinerary_next',
  'quiet_mode',
  'chatter_resume',
  'command_unknown',
  'chatter_quantum',
  'chatter_cruise',
  'chatter_on_foot',
  'chatter_combat_clear'
] as const

export type NettySlot = (typeof NETTY_SLOTS)[number]

export const NETTY_SLOT_SET = new Set<string>(NETTY_SLOTS)

export function isNettySlot(value: string): value is NettySlot {
  return NETTY_SLOT_SET.has(value)
}

const LEGACY_TO_NETTY: Record<string, NettySlot> = {
  ship_power_on: 'power_on',
  ship_power_off: 'power_off',
  quantum_spooling: 'quantum_spool',
  command_ack: 'ack_generic',
  shields_critical: 'shields_down',
  shields_restored: 'ack_generic',
  quantum_fuel_low: 'fuel_low',
  mode_nav: 'mode_utility',
  mode_mining: 'mode_utility',
  mode_salvage: 'mode_utility',
  crimestat_up: 'crimestat_alert',
  crimestat_clear: 'ack_generic',
  itinerary_arrived: 'itinerary_next',
  itinerary_mismatch: 'command_unknown',
  master_caution: 'ack_generic',
  power_shields_max: 'power_shields',
  power_engines_max: 'power_engines',
  power_weapons_max: 'power_weapons',
  power_balance: 'power_reset',
  power_adjust: 'ack_generic',
  doors_open: 'doors_toggle',
  doors_close: 'doors_toggle',
  starmap_open: 'ack_generic'
}

export function nettySlotFor(event: string | undefined | null): NettySlot {
  if (!event) return 'ack_generic'
  if (isNettySlot(event)) return event
  return LEGACY_TO_NETTY[event] ?? 'ack_generic'
}

export function nettySlotForCallout(id: string): NettySlot {
  if (id.startsWith('shield-50')) return 'shields_low'
  if (id.startsWith('shield-25') || id === 'shield-down' || id.startsWith('face-down')) return 'shields_down'
  if (id === 'shield-restored') return 'ack_generic'
  if (id.startsWith('h-') || id.startsWith('q-')) return 'fuel_low'
  if (id === 'qt-spooled') return 'quantum_spool'
  if (id === 'qt-jump') return 'quantum_engaged'
  if (id === 'qt-arrive') return 'quantum_arrived'
  if (id.startsWith('qt-eta-')) {
    const slot = id.slice('qt-eta-'.length)
    if (isNettySlot(slot)) return slot
  }
  if (id === 'qt-interdicted') return 'quantum_interdicted'
  if (id === 'cs-up') return 'crimestat_alert'
  if (id === 'cs-clear') return 'ack_generic'
  if (id === 'o2') return 'oxygen_low'
  if (id === 'rad') return 'radiation_high'
  if (id === 'g-high') return 'high_g'
  if (id === 'hull-critical') return 'hull_critical'
  if (id === 'health-low') return 'helmet_health_low'
  if (id === 'health-critical') return 'helmet_health_critical'
  if (id === 'temp-low') return 'helmet_temp_cold'
  if (id === 'temp-high') return 'helmet_temp_hot'
  if (id === 'hydration') return 'helmet_hydration_low'
  if (id === 'loco-foot') return 'helmet_on_foot'
  if (id === 'loco-eva') return 'helmet_eva'
  if (id === 'loco-seat') return 'helmet_seated'
  if (id === 'missile-lock') return 'missile_lock'
  if (id === 'contract-update') return 'contract_update'
  if (id.startsWith('chatter-')) {
    const slot = id.slice('chatter-'.length)
    if (isNettySlot(slot)) return slot
  }
  return 'ack_generic'
}
