import { useState } from 'react'
import {
  LOCATION_PRESETS,
  activeStop,
  courseMismatch,
  parseItinerary,
  stop
} from '../../../shared/itinerary'
import type { CopilotState, Itinerary } from '../../../shared/types'

export function ItineraryModule({
  state,
  itinerary,
  onChange
}: {
  state: CopilotState
  itinerary: Itinerary
  onChange: (next: Itinerary) => void
}) {
  const [draft, setDraft] = useState('')
  const current = activeStop(itinerary)
  const mismatch = courseMismatch(state, itinerary)
  const qt = state.quantum

  const add = (name: string) => {
    const trimmed = name.trim()
    if (!trimmed) return
    onChange({ ...itinerary, stops: [...itinerary.stops, stop(trimmed)] })
    setDraft('')
  }

  const move = (index: number, delta: number) => {
    const next = index + delta
    if (next < 0 || next >= itinerary.stops.length) return
    const stops = [...itinerary.stops]
    const [item] = stops.splice(index, 1)
    stops.splice(next, 0, item)
    onChange({ ...itinerary, stops, activeIndex: Math.min(itinerary.activeIndex, stops.length - 1) })
  }

  return (
    <div className="itinerary-board">
      <div className="itinerary-head">
        <b>{itinerary.name}</b>
        {mismatch && <span className="badge warn">Course mismatch</span>}
      </div>
      <p className="help">
        Active leg: {current?.name ?? 'No stop'} · QT {qt?.state ?? '—'}
        {qt?.etaSeconds != null ? ` · ETA ${Math.round(qt.etaSeconds)}s` : ''}
        {qt?.remainingDistanceM != null ? ` · ${Math.round(qt.remainingDistanceM / 1000)} km` : ''}
      </p>
      {mismatch && (
        <p className="warn-text">
          Quantum destination {qt?.destination} does not match {current?.name}.
        </p>
      )}
      <ol className="stop-list">
        {itinerary.stops.map((entry, index) => (
          <li key={entry.id} className={`${entry.done ? 'done' : ''} ${index === itinerary.activeIndex ? 'active' : ''}`}>
            <input
              value={entry.name}
              onChange={(event) => {
                const stops = itinerary.stops.map((item) => (item.id === entry.id ? { ...item, name: event.target.value } : item))
                onChange({ ...itinerary, stops })
              }}
            />
            <button onClick={() => move(index, -1)}>Up</button>
            <button onClick={() => move(index, 1)}>Down</button>
            <button
              onClick={() =>
                onChange({
                  ...itinerary,
                  stops: itinerary.stops.filter((item) => item.id !== entry.id),
                  activeIndex: Math.max(0, Math.min(itinerary.activeIndex, itinerary.stops.length - 2))
                })
              }
            >
              Remove
            </button>
          </li>
        ))}
      </ol>
      <div className="itinerary-add">
        <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Custom stop" />
        <button onClick={() => add(draft)}>Add stop</button>
        <select defaultValue="" onChange={(event) => { if (event.target.value) add(event.target.value); event.target.value = '' }}>
          <option value="">Quick-add location</option>
          {LOCATION_PRESETS.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
      </div>
      <div className="itinerary-actions">
        <button
          onClick={async () => {
            await navigator.clipboard.writeText(JSON.stringify(itinerary, null, 2))
          }}
        >
          Export JSON
        </button>
        <button
          onClick={() => {
            const json = prompt('Paste itinerary JSON')
            if (!json) return
            onChange(parseItinerary(JSON.parse(json)))
          }}
        >
          Import JSON
        </button>
        <button onClick={() => void window.graves.trigger('mobiglas')}>Open Starmap</button>
      </div>
      <p className="help">Star Citizen 5.0 telemetry cannot plot Starmap routes directly. Set the next leg in the in-game Starmap.</p>
    </div>
  )
}
