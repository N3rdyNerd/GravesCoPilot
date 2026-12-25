export const SOUND_EVENTS = [
  'shields_low',
  'shields_critical',
  'shields_restored',
  'fuel_low',
  'quantum_fuel_low',
  'quantum_spooling',
  'quantum_engaged',
  'quantum_arrived',
  'gear_down',
  'gear_up',
  'mode_combat',
  'mode_nav',
  'mode_mining',
  'mode_salvage',
  'crimestat_up',
  'crimestat_clear',
  'itinerary_arrived',
  'itinerary_mismatch',
  'command_ack',
  'master_caution'
] as const

export type SoundEvent = (typeof SOUND_EVENTS)[number]

const KEYWORDS: Record<SoundEvent, string[]> = {
  shields_low: ['shield', 'low'],
  shields_critical: ['shield', 'critical', 'down'],
  shields_restored: ['shield', 'restor', 'online', 'up'],
  fuel_low: ['fuel', 'hydrogen', 'low'],
  quantum_fuel_low: ['quantum', 'fuel', 'low'],
  quantum_spooling: ['quantum', 'spool', 'spooling'],
  quantum_engaged: ['quantum', 'jump', 'engage', 'engaged'],
  quantum_arrived: ['quantum', 'arriv', 'destination'],
  gear_down: ['gear', 'down', 'landing'],
  gear_up: ['gear', 'up'],
  mode_combat: ['combat', 'scm'],
  mode_nav: ['nav', 'navigation'],
  mode_mining: ['mining', 'mine'],
  mode_salvage: ['salvage'],
  crimestat_up: ['crime', 'wanted', 'crimestat'],
  crimestat_clear: ['crime', 'clear', 'clean'],
  itinerary_arrived: ['arriv', 'waypoint', 'destination'],
  itinerary_mismatch: ['mismatch', 'wrong', 'course'],
  command_ack: ['ack', 'roger', 'copy', 'affirm'],
  master_caution: ['caution', 'warning', 'alert']
}

export interface SoundClip {
  path: string
  name: string
  folder: string
}

export function matchSoundPack(clips: SoundClip[]): Record<SoundEvent, string[]> {
  const matched = Object.fromEntries(SOUND_EVENTS.map((event) => [event, [] as string[]])) as Record<SoundEvent, string[]>
  for (const clip of clips) {
    const haystack = `${clip.folder} ${clip.name}`.toLowerCase()
    for (const event of SOUND_EVENTS) {
      if (KEYWORDS[event].some((word) => haystack.includes(word))) matched[event].push(clip.path)
    }
  }
  return matched
}

export function pickClip(paths: string[], lastPath: string | null, random = Math.random): string | null {
  if (!paths.length) return null
  const choices = paths.length > 1 && lastPath ? paths.filter((path) => path !== lastPath) : paths
  const pool = choices.length ? choices : paths
  return pool[Math.floor(random() * pool.length)] ?? pool[0]
}

export function eventForCallout(id: string): SoundEvent | null {
  if (id.startsWith('shield-50')) return 'shields_low'
  if (id.startsWith('shield-25') || id === 'shield-down') return 'shields_critical'
  if (id === 'shield-restored') return 'shields_restored'
  if (id.startsWith('h-')) return 'fuel_low'
  if (id.startsWith('q-')) return 'quantum_fuel_low'
  if (id === 'qt-spooled') return 'quantum_spooling'
  if (id === 'qt-jump') return 'quantum_engaged'
  if (id === 'qt-arrive') return 'quantum_arrived'
  if (id === 'cs-up') return 'crimestat_up'
  if (id === 'cs-clear') return 'crimestat_clear'
  return 'master_caution'
}
