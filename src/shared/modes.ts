import type { CopilotState } from './types'

export const MASTER_MODES = ['NAVIGATION', 'SCM', 'STEALTH'] as const
export const OPERATOR_MODES = [
  'FLIGHT',
  'COMBAT',
  'TURRET',
  'MISSILE',
  'SCANNING',
  'MINING',
  'QUANTUM_NAVIGATION',
  'REFUEL',
  'SALVAGE'
] as const

export type CockpitMode =
  | 'nav'
  | 'scm'
  | 'stealth'
  | 'combat'
  | 'turret'
  | 'missile'
  | 'scanning'
  | 'mining'
  | 'quantum'
  | 'refuel'
  | 'salvage'
  | 'on-foot'
  | 'eva'
  | 'flight'

export function deriveMode(state: CopilotState | null): CockpitMode {
  if (!state) return 'flight'
  if (state.locomotion === 'EVA') return 'eva'
  if (state.context === 'on-foot' || state.locomotion === 'ON_FOOT') return 'on-foot'
  const operator = state.operatorMode
  if (operator === 'COMBAT') return 'combat'
  if (operator === 'TURRET' || state.context === 'turret') return 'turret'
  if (operator === 'MISSILE') return 'missile'
  if (operator === 'SCANNING') return 'scanning'
  if (operator === 'MINING') return 'mining'
  if (operator === 'QUANTUM_NAVIGATION') return 'quantum'
  if (operator === 'REFUEL') return 'refuel'
  if (operator === 'SALVAGE') return 'salvage'
  if (state.flight?.masterMode === 'STEALTH') return 'stealth'
  if (state.flight?.masterMode === 'NAVIGATION') return 'nav'
  if (state.flight?.masterMode === 'SCM') return 'scm'
  return 'flight'
}

export function headerModeActive(entry: string, state: CopilotState | null, manualMode: string, autoSwitch: boolean): boolean {
  if (!autoSwitch) return manualMode === entry
  if (entry === 'nav') return state?.flight?.masterMode === 'NAVIGATION'
  if (entry === 'scm') return state?.flight?.masterMode === 'SCM'
  if (entry === 'stealth') return state?.flight?.masterMode === 'STEALTH'
  if (entry === 'mining') return state?.operatorMode === 'MINING'
  if (entry === 'salvage') return state?.operatorMode === 'SALVAGE'
  if (entry === 'scanning') return state?.operatorMode === 'SCANNING'
  if (entry === 'quantum') return state?.operatorMode === 'QUANTUM_NAVIGATION'
  return false
}

export function modeLabel(mode: string): string {
  const labels: Record<string, string> = {
    nav: 'NAV',
    scm: 'SCM',
    stealth: 'STEALTH',
    combat: 'COMBAT',
    turret: 'TURRET',
    missile: 'MISSILE',
    scanning: 'SCAN',
    mining: 'MINING',
    quantum: 'QUANTUM',
    refuel: 'REFUEL',
    salvage: 'SALVAGE',
    'on-foot': 'ON FOOT',
    eva: 'EVA',
    flight: 'FLIGHT'
  }
  return labels[mode] ?? mode.toUpperCase()
}

export function actionForMode(mode: string): string | null {
  switch (mode) {
    case 'scm':
    case 'combat':
      return 'v_master_mode_set_scm'
    case 'nav':
      return 'v_master_mode_set_nav'
    case 'stealth':
      return 'v_master_mode_set_stealth'
    case 'mining':
    case 'salvage':
    case 'scanning':
    case 'quantum':
    case 'missile':
    case 'refuel':
    case 'turret':
      return 'v_operator_mode_cycle_forward'
    default:
      return null
  }
}
