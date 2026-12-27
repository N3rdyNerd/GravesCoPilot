import type { CopilotState, Itinerary, ItineraryStop } from './types'

export const LOCATION_PRESETS = [
  'Port Tressler',
  'New Babbage',
  'Area18',
  'Baijini Point',
  'Lorville',
  'Everus Harbor',
  'Orison',
  'Seraphim Station',
  'CRU-L1',
  'HUR-L1',
  'ARC-L1',
  'MIC-L1',
  'Checkmate',
  'Ruin Station',
  'Orbituary'
]

export function emptyItinerary(): Itinerary {
  return { name: 'Graves route', stops: [], activeIndex: 0 }
}

export function sampleItinerary(): Itinerary {
  return {
    name: 'Stanton hop',
    activeIndex: 0,
    stops: [
      stop('Port Tressler'),
      stop('Orison'),
      stop('Seraphim Station'),
      stop('Baijini Point')
    ]
  }
}

export function stop(name: string): ItineraryStop {
  return { id: `${Date.now()}-${Math.random().toString(16).slice(2)}`, name: name.trim(), done: false }
}

export function activeStop(itinerary: Itinerary): ItineraryStop | null {
  return itinerary.stops[itinerary.activeIndex] ?? null
}

export function namesMatch(left: string, right: string): boolean {
  const a = left.trim().toLowerCase()
  const b = right.trim().toLowerCase()
  if (!a || !b) return false
  return a.includes(b) || b.includes(a)
}

export function locationMatchesStop(state: CopilotState, stopName: string): boolean {
  const names = state.vitals?.locationHierarchy?.length
    ? state.vitals.locationHierarchy
    : state.vitals?.location
      ? [state.vitals.location]
      : []
  return names.some((name) => namesMatch(name, stopName))
}

export function courseMismatch(state: CopilotState, itinerary: Itinerary): boolean {
  const destination = state.quantum?.destination
  const current = activeStop(itinerary)
  if (!destination || !current || current.done) return false
  return !namesMatch(destination, current.name)
}

export function arriveIfMatched(state: CopilotState, itinerary: Itinerary): { itinerary: Itinerary; announcement: string | null } {
  const current = activeStop(itinerary)
  if (!current || current.done) return { itinerary, announcement: null }
  if (!locationMatchesStop(state, current.name)) return { itinerary, announcement: null }
  const stops = itinerary.stops.map((entry, index) => (index === itinerary.activeIndex ? { ...entry, done: true } : entry))
  const nextIndex = Math.min(itinerary.activeIndex + 1, Math.max(stops.length - 1, 0))
  const next = stops[nextIndex]
  const announcement =
    next && nextIndex !== itinerary.activeIndex
      ? `Arrived at ${current.name}. Next stop: ${next.name}. Set route in Starmap.`
      : `Arrived at ${current.name}.`
  return {
    itinerary: { ...itinerary, stops, activeIndex: next && !next.done ? nextIndex : itinerary.activeIndex },
    announcement
  }
}

export function parseItinerary(raw: unknown): Itinerary {
  if (!raw || typeof raw !== 'object') throw new Error('Itinerary JSON must be an object')
  const value = raw as Partial<Itinerary>
  const stops = Array.isArray(value.stops)
    ? value.stops
        .map((entry) => {
          if (!entry || typeof entry !== 'object') return null
          const item = entry as Partial<ItineraryStop>
          if (typeof item.name !== 'string' || !item.name.trim()) return null
          return { id: typeof item.id === 'string' ? item.id : stop(item.name).id, name: item.name.trim(), done: Boolean(item.done) }
        })
        .filter((entry): entry is ItineraryStop => Boolean(entry))
    : []
  return {
    name: typeof value.name === 'string' ? value.name : 'Imported route',
    stops,
    activeIndex: Math.max(0, Math.min(stops.length - 1, Number(value.activeIndex) || 0))
  }
}
