import type { TriggerableAction } from './types'

export const FALLBACK_ACTIONS: TriggerableAction[] = [
  { actionName: 'v_toggle_landing_system', category: 'spaceship_general', holdable: false },
  { actionName: 'v_lights', category: 'lights_controller', holdable: false },
  { actionName: 'v_toggle_all_doors', category: 'spaceship_doors', holdable: false },
  { actionName: 'v_toggle_all_doorlocks', category: 'spaceship_doors', holdable: false },
  { actionName: 'v_power_toggle', category: 'spaceship_power', holdable: false },
  { actionName: 'v_power_toggle_thrusters', category: 'spaceship_power', holdable: false },
  { actionName: 'v_power_toggle_weapons', category: 'spaceship_power', holdable: false },
  { actionName: 'v_power_toggle_shields', category: 'spaceship_power', holdable: false },
  { actionName: 'v_master_mode_set_scm', category: 'spaceship_general', holdable: false },
  { actionName: 'v_master_mode_set_nav', category: 'spaceship_general', holdable: false },
  { actionName: 'v_master_mode_set_stealth', category: 'spaceship_general', holdable: false },
  { actionName: 'v_master_mode_cycle', category: 'spaceship_general', holdable: false },
  { actionName: 'v_operator_mode_cycle_forward', category: 'spaceship_general', holdable: false },
  { actionName: 'mobiglas', category: 'player', holdable: false },
  { actionName: 'v_vtol_toggle', category: 'spaceship_general', holdable: false },
  { actionName: 'v_ifcs_vector_decoupling_toggle', category: 'spaceship_ifcs', holdable: false },
  { actionName: 'v_light_amplification_toggle', category: 'seat_general', holdable: false },
  { actionName: 'v_power_preset_weapons_max', category: 'spaceship_power', holdable: false },
  { actionName: 'v_power_preset_shields_max', category: 'spaceship_power', holdable: false },
  { actionName: 'v_power_preset_engines_max', category: 'spaceship_power', holdable: false },
  { actionName: 'v_power_preset_shields_half', category: 'spaceship_power', holdable: false },
  { actionName: 'v_power_reset', category: 'spaceship_power', holdable: false },
  { actionName: 'v_docking_request', category: 'spaceship_docking', holdable: false },
  { actionName: 'v_quantum_spool', category: 'spaceship_quantum', holdable: false },
  { actionName: 'v_quantum_engage', category: 'spaceship_quantum', holdable: false },
  { actionName: 'v_radar_ping', category: 'spaceship_radar', holdable: false }
]

export const ACTION_LABELS: Record<string, string> = {
  v_toggle_landing_system: 'Landing Gear',
  v_lights: 'Exterior Lights',
  v_toggle_all_doors: 'Doors',
  v_toggle_all_doorlocks: 'Door Locks',
  v_power_toggle: 'Ship Power',
  v_power_toggle_thrusters: 'Thruster Power',
  v_power_toggle_weapons: 'Weapon Power',
  v_power_toggle_shields: 'Shield Power',
  v_master_mode_set_scm: 'Master Mode SCM',
  v_master_mode_set_nav: 'Master Mode NAV',
  v_master_mode_set_stealth: 'Master Mode Stealth',
  v_master_mode_cycle: 'Master Mode',
  v_operator_mode_cycle_forward: 'Operator Mode',
  mobiglas: 'Open Starmap',
  v_vtol_toggle: 'VTOL',
  v_ifcs_vector_decoupling_toggle: 'Coupled / Decoupled',
  v_light_amplification_toggle: 'Night Vision'
}

export function actionLabel(name: string): string {
  return ACTION_LABELS[name] ?? name.replace(/^v_/, '').replace(/_/g, ' ')
}
