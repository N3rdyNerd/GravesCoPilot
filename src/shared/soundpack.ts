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
  'master_caution',
  'oxygen_low',
  'radiation_high',
  'high_g',
  'power_shields_max',
  'power_engines_max',
  'power_weapons_max',
  'power_balance',
  'power_adjust',
  'docking_request',
  'doors_open',
  'doors_close',
  'starmap_open',
  'ship_power_on',
  'ship_power_off'
] as const

export type SoundEvent = (typeof SOUND_EVENTS)[number]

export interface SoundClip {
  path: string
  name: string
  folder: string
}

interface MatchRule {
  groups: string[][]
  exclude?: string[]
  folders?: string[]
}

const GLOBAL_EXCLUDE = [
  'blank',
  'marker',
  'stand down',
  'cancel',
  'cannot',
  'unable',
  'declined',
  'are you sure',
  'already off',
  'self destruct',
  'aliens'
]

const ON_EXCLUDE = [' off', 'disabled', 'disengaged', 'offline', 'already off']

const RULES: Record<SoundEvent, MatchRule> = {
  shields_low: { groups: [['shield', 'low'], ['shield', 'deplet'], ['shield', 'weak'], ['shield', 'fifty']], exclude: [...ON_EXCLUDE, 'critical', 'down', 'fail'] },
  shields_critical: { groups: [['shield', 'critical'], ['shield', 'down'], ['shield', 'fail'], ['shield', 'offline'], ['shield', 'collaps']] },
  shields_restored: { groups: [['shield', 'restor'], ['shield', 'online'], ['shield', 'recharg'], ['shield', 'nominal']], exclude: ON_EXCLUDE },
  fuel_low: { groups: [['fuel', 'low'], ['hydrogen', 'low'], ['fuel', 'critical']], exclude: ['quantum'] },
  quantum_fuel_low: { groups: [['quantum', 'fuel', 'low'], ['quantum', 'low'], ['jump fuel', 'low']] },
  quantum_spooling: { groups: [['quantum', 'spool'], ['spooling'], ['spool', 'drive']] },
  quantum_engaged: { groups: [['quantum', 'engag'], ['jump', 'engag'], ['quantum', 'jump'], ['entering quantum']], exclude: ['spool'] },
  quantum_arrived: { groups: [['quantum', 'arriv'], ['destination', 'reach'], ['exiting quantum'], ['jump complete']] },
  gear_down: { groups: [['gear', 'down'], ['gear', 'lower'], ['gear', 'deploy'], ['landing gear']], exclude: ['up', 'retract', 'raise'] },
  gear_up: { groups: [['gear', 'up'], ['gear', 'retract'], ['gear', 'raise']], exclude: ['down', 'lower', 'deploy'] },
  mode_combat: { groups: [['combat mode'], ['scm mode'], ['combat']], folders: ['systems and displays', 'systems'] },
  mode_nav: { groups: [['nav mode'], ['navigation mode'], ['nav']], exclude: ['quantum'] },
  mode_mining: { groups: [['mining'], ['mining mode']] },
  mode_salvage: { groups: [['salvage'], ['salvage mode']] },
  crimestat_up: { groups: [['crime'], ['wanted'], ['crimestat']], exclude: ['clear', 'clean'] },
  crimestat_clear: { groups: [['crime', 'clear'], ['record', 'clean'], ['crimestat', 'clear']] },
  itinerary_arrived: { groups: [['arriv'], ['waypoint', 'reach']] },
  itinerary_mismatch: { groups: [['mismatch'], ['wrong course'], ['wrong destination']] },
  command_ack: {
    groups: [['affirmative'], ['acknowledged'], ['by your command'], ['confirmed'], ['engaging'], ['roger'], ['copy that']],
    folders: ['acknowledgements', 'acknowledgments']
  },
  master_caution: {
    groups: [['master caution'], ['caution']],
    exclude: ['opening doors', 'closing doors', 'yellow alert', 'heat', 'overheat', 'thermal', 'fuel', 'shield', 'stand down', 'cancel', 'self destruct', 'cargo', 'door']
  },
  oxygen_low: {
    groups: [['oxygen'], ['life support'], ['cabin pressure'], ['depressuriz'], ['atmospheric failure'], ['remlock']],
    exclude: ['heat', 'overheat', 'thermal', 'stand down', 'cancel']
  },
  radiation_high: {
    groups: [['radiation'], ['biohazard'], ['contamina'], ['hazard']],
    exclude: ['heat', 'overheat', 'thermal']
  },
  high_g: {
    groups: [['g force'], ['g-force'], ['high g'], ['blackout'], ['gravity']],
    exclude: ['heat', 'overheat', 'thermal']
  },
  power_shields_max: { groups: [['all power to shields'], ['divert power to shields'], ['maximum power to shields'], ['full power to shields']] },
  power_engines_max: { groups: [['all power to engines'], ['divert power to engines'], ['maximum power to engines'], ['full power to engines']] },
  power_weapons_max: { groups: [['all power to weapons'], ['diverting power to weapons'], ['divert power to weapons'], ['maximum power to weapons']] },
  power_balance: { groups: [['balance power'], ['equalize power'], ['reset power'], ['power balanced']] },
  power_adjust: { groups: [['divert power'], ['power to shields'], ['power to engines'], ['power to weapons'], ['half power']], folders: ['power management'] },
  docking_request: { groups: [['docking'], ['request landing'], ['landing clearance'], ['call atc']], folders: ['docking requests'] },
  doors_open: { groups: [['opening doors'], ['open doors'], ['doors open']] },
  doors_close: { groups: [['closing doors'], ['close doors'], ['doors close'], ['doors closed']] },
  starmap_open: { groups: [['cartography'], ['starmap'], ['star map'], ['mobiglass'], ['mobiglas'], ['mobi glass']] },
  ship_power_on: { groups: [['power on'], ['flight ready'], ['systems online'], ['ship online'], ['powering up']], exclude: ON_EXCLUDE },
  ship_power_off: { groups: [['power off'], ['power down'], ['shut down'], ['shutting down'], ['systems offline']] }
}

export function clipPhrase(clip: SoundClip): string {
  return `${clip.folder} ${clip.name.replace(/\.[^.]+$/, '')}`
    .toLowerCase()
    .replace(/[_\\/-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function hasGroup(text: string, group: string[]): boolean {
  return group.every((word) => text.includes(word))
}

export function clipMatchesEvent(clip: SoundClip, event: SoundEvent): boolean {
  const text = ` ${clipPhrase(clip)} `
  if (GLOBAL_EXCLUDE.some((word) => text.includes(word))) return false
  const rule = RULES[event]
  if (rule.exclude?.some((word) => text.includes(word))) return false
  if (rule.groups.some((group) => hasGroup(text, group))) return true
  if (rule.folders?.some((folder) => clip.folder.toLowerCase().includes(folder))) {
    if (event === 'command_ack') return true
    if (event === 'power_adjust' && /power/.test(text)) return true
    if (event === 'docking_request' && /dock|land|atc/.test(text)) return true
    if (event === 'mode_combat' && /combat|scm/.test(text)) return true
  }
  return false
}

export function matchSoundPack(clips: SoundClip[]): Record<SoundEvent, string[]> {
  const matched = Object.fromEntries(SOUND_EVENTS.map((event) => [event, [] as string[]])) as Record<SoundEvent, string[]>
  for (const clip of clips) {
    for (const event of SOUND_EVENTS) {
      if (clipMatchesEvent(clip, event)) matched[event].push(clip.path)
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
  if (id === 'o2') return 'oxygen_low'
  if (id === 'rad') return 'radiation_high'
  if (id === 'g-high') return 'high_g'
  return 'master_caution'
}

export function filterClips(clips: SoundClip[], query: string): SoundClip[] {
  const needle = query.trim().toLowerCase()
  if (!needle) return clips
  return clips.filter((clip) => `${clip.folder} ${clip.name}`.toLowerCase().includes(needle))
}
