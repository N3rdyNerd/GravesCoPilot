import type { PowerIntent } from './power'
import type { TriggerableAction } from './types'

const MAX_ACTIONS: Record<string, string[]> = {
  shields: ['v_engineering_assignment_shields_max', 'v_capacitor_assignment_shield_max', 'v_power_preset_shields_max'],
  weapons: ['v_engineering_assignment_weapons_max', 'v_capacitor_assignment_weapon_max', 'v_power_preset_weapons_max'],
  engines: ['v_engineering_assignment_engine_max', 'v_capacitor_assignment_engine_max', 'v_power_preset_engines_max']
}

const RESET_ACTIONS = ['v_engineering_assignment_reset', 'v_capacitor_assignment_reset', 'v_power_reset']

export function resolvePowerAction(intent: PowerIntent | undefined, actions: TriggerableAction[]): string | null {
  if (!intent) return null
  const names = new Set(actions.map((action) => action.actionName))
  const pick = (candidates: string[]) => candidates.find((name) => names.has(name)) ?? null
  if (intent.kind === 'balance') return pick(RESET_ACTIONS)
  if (intent.kind === 'max' && intent.system) return pick(MAX_ACTIONS[intent.system] ?? [])
  if (intent.kind === 'half' && intent.system === 'shields') {
    return pick(['v_engineering_assignment_shields_increase', 'v_power_preset_shields_half'])
  }
  return null
}

export function powerIntentLabel(intent: PowerIntent | undefined): string {
  if (!intent) return 'Power'
  if (intent.kind === 'balance') return 'Balance power'
  if (intent.kind === 'max' && intent.system === 'shields') return 'Max shields'
  if (intent.kind === 'max' && intent.system === 'weapons') return 'Max weapons'
  if (intent.kind === 'max' && intent.system === 'engines') return 'Max engines'
  if (intent.kind === 'half' && intent.system) return `Half ${intent.system}`
  return 'Power'
}
