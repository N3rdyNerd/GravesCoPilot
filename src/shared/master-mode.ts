export type NormalizedMasterMode = 'NAVIGATION' | 'SCM' | 'STEALTH'

const NAV_TOKENS = new Set(['NAV', 'NAVIGATION', 'NAVMODE', 'MASTERMODENAV', 'MASTERMODENAVIGATION'])
const SCM_TOKENS = new Set(['SCM', 'COMBAT', 'MASTERMODESCM'])
const STEALTH_TOKENS = new Set(['STEALTH', 'MASTERMODESTEALTH'])

export function rawMasterModeValue(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value === 'string' && value.trim()) return value.trim()
  return null
}

export function normalizeMasterMode(value: unknown): NormalizedMasterMode | null {
  if (value === null || value === undefined) return null
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value === 1) return 'NAVIGATION'
    if (value === 2) return 'SCM'
    if (value === 3) return 'STEALTH'
    return null
  }
  if (typeof value !== 'string') return null
  const compact = value
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
  if (!compact || compact.endsWith('UNSPECIFIED') || compact === '0') return null
  if (compact === '1') return 'NAVIGATION'
  if (compact === '2') return 'SCM'
  if (compact === '3') return 'STEALTH'

  const stripped = compact
    .replace(/^VEHICLE/, '')
    .replace(/^MASTERMODE/, '')
    .replace(/^MODE/, '')

  if (NAV_TOKENS.has(compact) || NAV_TOKENS.has(stripped) || stripped === 'NAV' || stripped.endsWith('NAVIGATION')) {
    return 'NAVIGATION'
  }
  if (SCM_TOKENS.has(compact) || SCM_TOKENS.has(stripped) || stripped === 'SCM' || stripped.endsWith('SCM')) {
    return 'SCM'
  }
  if (STEALTH_TOKENS.has(compact) || STEALTH_TOKENS.has(stripped) || stripped.endsWith('STEALTH')) {
    return 'STEALTH'
  }
  return null
}

export function normalizeOperatorMode(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const names = ['UNSPECIFIED', 'INACTIVE', 'FLIGHT', 'COMBAT', 'TURRET', 'MISSILE', 'SCANNING', 'MINING', 'QUANTUM_NAVIGATION', 'REFUEL', '', 'SALVAGE']
    return names[value] || String(value)
  }
  if (typeof value !== 'string' || !value.trim()) return null
  const compact = value.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_')
  return compact
    .replace(/^ACTOR_OPERATOR_MODE_/, '')
    .replace(/^OPERATOR_MODE_/, '')
}

export function normalizeLocomotion(value: unknown): string | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    if (value === 1) return 'ON_FOOT'
    if (value === 2) return 'EVA'
    if (value === 3) return 'SEATED'
    return String(value)
  }
  if (typeof value !== 'string' || !value.trim()) return null
  const compact = value.trim().toUpperCase().replace(/[^A-Z0-9]+/g, '_')
  const stripped = compact.replace(/^ACTOR_LOCOMOTION_STATE_/, '').replace(/^LOCOMOTION_/, '')
  if (stripped === 'ONFOOT' || stripped === 'ON_FOOT') return 'ON_FOOT'
  return stripped
}
