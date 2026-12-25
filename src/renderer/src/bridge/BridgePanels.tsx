import type { CopilotState } from '../../../shared/types'

function pct(value: number | null | undefined): string {
  return value === null || value === undefined ? 'unread' : `${Math.round(value * 100)}%`
}

function num(value: number | null | undefined, suffix = ''): string {
  return value === null || value === undefined ? 'unread' : `${Math.round(value)}${suffix}`
}

export function Tile({ label, value, tone }: { label: string; value: string; tone?: 'ok' | 'warn' | 'off' }) {
  return (
    <div className={`bridge-tile ${tone ?? ''}`}>
      <label>{label}</label>
      <b>{value}</b>
    </div>
  )
}

export function FuelVitalsPanel({ state }: { state: CopilotState | null }) {
  const power = state?.power
  const powered = [power?.powerplants, power?.engines, power?.shields, power?.weapons].filter((flag) => flag === true).length
  const known = [power?.powerplants, power?.engines, power?.shields, power?.weapons].filter((flag) => flag !== null && flag !== undefined).length
  return (
    <div className="bridge-tiles dense">
      <Tile label="Hydrogen" value={pct(state?.fuel?.hydrogen)} tone={(state?.fuel?.hydrogen ?? 1) < 0.25 ? 'warn' : 'ok'} />
      <Tile label="Quantum fuel" value={pct(state?.fuel?.quantum)} tone={(state?.fuel?.quantum ?? 1) < 0.25 ? 'warn' : 'ok'} />
      <Tile label="Hull" value={pct(state?.vehicle?.hull)} />
      <Tile label="Shields" value={pct(state?.shields?.level)} />
      <Tile label="Ship power" value={known ? `${powered}/${known} online` : 'unread'} />
    </div>
  )
}

export function DockingPanel({ state }: { state: CopilotState | null }) {
  const flight = state?.flight
  return (
    <div>
      <div className="bridge-tiles">
        <Tile label="Gear" value={flight?.gear ?? 'unread'} />
        <Tile label="VTOL" value="unread" tone="off" />
        <Tile label="Coupled" value="unread" tone="off" />
        <Tile label="Doors" value={flight?.doorsOpen ?? 'unread'} />
        <Tile label="Locks" value="unread" tone="off" />
        <Tile label="State / Alt" value={flight?.landed ? `Landed · ${num(flight.altitude, ' m')}` : num(flight?.altitude, ' m')} />
      </div>
      <p className="help">VTOL, coupled, and lock state are not published on the Alpha 5 telemetry stream.</p>
    </div>
  )
}

export function LocationPanel({ state }: { state: CopilotState | null }) {
  const zone = state?.vitals?.locationHierarchy?.length ? state.vitals.locationHierarchy.join(' / ') : state?.vitals?.location
  return (
    <div className="bridge-tiles">
      <Tile label="System" value={state?.vitals?.locationHierarchy?.[0] ?? 'unread'} />
      <Tile label="Location / Zone" value={zone ?? 'unread'} />
      <Tile label="Altitude" value={num(state?.flight?.altitude, ' m')} />
      <Tile label="Heading" value={num(state?.flight?.heading, '°')} />
      <Tile label="Speed" value={num(state?.flight?.speed, ' m/s')} />
      <Tile label="Boost" value={state?.flight ? (state.flight.boostEngaged ? 'Engaged' : 'Ready') : 'unread'} />
    </div>
  )
}

export function QuantumPanel({ state }: { state: CopilotState | null }) {
  const quantum = state?.quantum
  if (!quantum) return <p className="help">Quantum drive appears while you control a vehicle.</p>
  return (
    <div className="bridge-quantum">
      <Tile label="State" value={quantum.state ?? 'unread'} />
      <Tile label="Spool" value={pct(quantum.spoolRatio)} />
      <Tile label="Calibration" value={pct(quantum.calibrationRatio)} />
      <Tile label="ETA" value={quantum.etaSeconds === null ? 'No ETA' : `${Math.round(quantum.etaSeconds)} s`} />
      <Tile label="Destination" value={quantum.destination ?? 'None'} />
    </div>
  )
}
