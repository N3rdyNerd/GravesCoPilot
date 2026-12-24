import type { CopilotState, TriggerableAction } from '../../../shared/types'
import { actionLabel } from '../../../shared/actions'
import { faceLabel } from '../../../shared/telemetry/normalize'
import { num, pct } from '../format'

export function ShieldsModule({ state }: { state: CopilotState }) {
  const shields = state.shields
  if (!shields) return <Empty text="No shield reading. Sit in a ship with a shield controller." />
  const faces = shields.faces.length ? shields.faces : [shields.level ?? 0]
  return (
    <div className="shield-wrap">
      <div className={`shield-ring ${shields.hitFace !== null ? 'hit' : ''}`}>
        <svg viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="46" className="ring-bg" />
          <circle
            cx="60"
            cy="60"
            r="46"
            className="ring-fg"
            strokeDasharray={`${Math.round((shields.level ?? 0) * 289)} 289`}
          />
        </svg>
        <div className="shield-center">{pct(shields.level)}</div>
      </div>
      <div className="face-list">
        {faces.map((face, index) => (
          <div key={index} className={`face ${shields.hitFace === index ? 'hit' : ''} ${face <= 0.05 ? 'down' : ''}`}>
            <span>{faceLabel(index, faces.length)}</span>
            <b>{pct(face)}</b>
            <i style={{ width: pct(face) }} />
          </div>
        ))}
      </div>
    </div>
  )
}

export function HullModule({ state }: { state: CopilotState }) {
  if (!state.vehicle && !state.annunciators.length) {
    return <Empty text="Hull and warnings appear while you control a vehicle." />
  }
  return (
    <div>
      <Meter label="Hull integrity" value={state.vehicle?.hull ?? null} />
      <div className="annunciators">
        {state.annunciators.map((light) => (
          <span key={light.id} className={`ann ${light.severity}`}>
            {light.label}
          </span>
        ))}
      </div>
      <ul className="warnings">
        {state.warnings.length === 0 ? <li className="ok">No warnings</li> : state.warnings.map((warning) => <li key={warning}>{warning}</li>)}
      </ul>
    </div>
  )
}

export function FuelModule({ state }: { state: CopilotState }) {
  if (!state.fuel) return <Empty text="Fuel gauges appear while you control a vehicle." />
  return (
    <div className="stack">
      <Meter label="Hydrogen" value={state.fuel.hydrogen} warn={0.25} crit={0.1} />
      <Meter label="Quantum" value={state.fuel.quantum} warn={0.25} crit={0.1} missing="This vehicle reports no quantum fuel capacity." />
    </div>
  )
}

export function FlightModule({ state }: { state: CopilotState }) {
  const flight = state.flight
  if (!flight) return <Empty text="Flight instruments appear in a pilot or driver seat." />
  return (
    <div className="readout-grid">
      <Readout label="Speed" value={num(flight.speed, 0, ' m/s')} />
      <Readout label="Altitude" value={flight.altitude === null ? 'Space / no reading' : num(flight.altitude, 0, ' m')} />
      <Readout label="VSI" value={num(flight.verticalSpeed, 1, ' m/s')} />
      <Readout label="Boost" value={flight.boostEngaged ? `ON ${pct(flight.boostReserves)}` : pct(flight.boostReserves)} />
      <Readout label="Heading" value={num(flight.heading, 0, '°')} />
      <div className={`mode-badge ${flight.masterMode === 'SCM' ? 'scm' : 'nav'}`}>
        {flight.masterMode ?? 'MODE —'}
        {flight.masterModeSpooled === false ? ' spooling' : ''}
      </div>
    </div>
  )
}

export function QuantumModule({ state }: { state: CopilotState }) {
  const qt = state.quantum
  if (!qt) return <Empty text="No quantum drive on this vehicle, or you are not in a seat that reports it." />
  return (
    <div className="stack">
      <Readout label="State" value={qt.state ?? '—'} />
      <Meter label="Spool" value={qt.spoolRatio} />
      <Meter label="Calibration" value={qt.calibrationRatio} />
      <Readout label="Destination" value={qt.destination ?? 'None'} />
      <Readout label="ETA" value={qt.etaSeconds === null ? '—' : `${Math.ceil(qt.etaSeconds)} s`} />
    </div>
  )
}

export function WeaponsModule({ state }: { state: CopilotState }) {
  const weapons = state.weapons
  if (!weapons) return <Empty text="Weapon controls are not available in this seat." />
  return (
    <div>
      <Readout label="Group" value={weapons.presetName ?? `Preset ${weapons.presetIndex ?? '—'}`} />
      <ul className="plain">
        {weapons.weapons.map((weapon) => (
          <li key={weapon.name}>
            {weapon.name} · {weapon.ready ? 'ready' : weapon.powered ? 'powered' : 'offline'}
            {weapon.inPreset ? ' · group' : ''}
          </li>
        ))}
      </ul>
      <div className="cm-row">
        {weapons.countermeasures.map((cm) => (
          <span key={cm.type}>
            {cm.type} {cm.amount}
          </span>
        ))}
      </div>
    </div>
  )
}

export function VitalsModule({ state }: { state: CopilotState }) {
  const vitals = state.vitals
  if (!vitals) return <Empty text="Vitals appear once your character is in the universe." />
  return (
    <div className="readout-grid">
      <Meter label="Health" value={vitals.health.ratio} />
      <Meter label="Oxygen" value={vitals.oxygen.ratio} warn={0.25} />
      <Readout label="Heart" value={num(vitals.heartRate, 0, ' bpm')} />
      <Readout label="G-load" value={num(state.flight?.gCurrent ?? vitals.gravity, 1, ' G')} />
      <Readout label="Body temp" value={num(vitals.bodyTemp.current, 1, ' °C')} />
      <Readout label="Radiation" value={num(vitals.radiation, 2)} />
      <Readout label="aUEC" value={vitals.uec === null ? '—' : vitals.uec.toLocaleString()} />
      <Readout label="Location" value={vitals.location ?? 'Unknown'} />
      <Readout label="CrimeStat" value={vitals.crimeStat === null ? '—' : String(vitals.crimeStat)} />
    </div>
  )
}

export function ActionsModule({
  actions,
  onTrigger
}: {
  actions: TriggerableAction[]
  onTrigger: (name: string) => void
}) {
  if (!actions.length) return <Empty text="No triggerable actions yet. Connect with Game Telemetry Actions enabled, or use Simulator Mode." />
  return (
    <div className="action-pad">
      {actions.map((action) => (
        <button key={action.actionName} onClick={() => onTrigger(action.actionName)}>
          {actionLabel(action.actionName)}
        </button>
      ))}
    </div>
  )
}

export function DebugModule({ state }: { state: CopilotState }) {
  const debug = state.debug
  if (!debug) {
    return <Empty text="Performance stats need Game Telemetry Debug Info turned on in COMMS/FOIP. Simulator Mode includes them." />
  }
  return (
    <div className="readout-grid">
      <Readout label="FPS" value={num(debug.fps, 1)} />
      <Readout label="Frame" value={num(debug.frameTimeMs, 1, ' ms')} />
      <Readout label="Main" value={num(debug.mainThreadMs, 1, ' ms')} />
      <Readout label="Render" value={num(debug.renderThreadMs, 1, ' ms')} />
      <Readout label="GPU" value={num(debug.gpuMs, 1, ' ms')} />
      <Readout label="VRAM" value={debug.vramUsedMb === null ? '—' : `${debug.vramUsedMb}/${debug.vramBudgetMb} MiB`} />
      <Readout label="Ping" value={num(debug.pingMs, 0, ' ms')} />
      <Readout label="Loss" value={num(debug.packetLossPercent, 1, '%')} />
    </div>
  )
}

function Meter({
  label,
  value,
  warn,
  crit,
  missing
}: {
  label: string
  value: number | null
  warn?: number
  crit?: number
  missing?: string
}) {
  if (value === null) return <Empty text={missing ?? `${label} has no reading.`} />
  const tone = crit !== undefined && value <= crit ? 'crit' : warn !== undefined && value <= warn ? 'warn' : ''
  return (
    <div className={`meter ${tone}`}>
      <div className="meter-label">
        <span>{label}</span>
        <b>{pct(value)}</b>
      </div>
      <div className="meter-track">
        <i style={{ width: pct(value) }} />
      </div>
    </div>
  )
}

function Readout({ label, value }: { label: string; value: string }) {
  return (
    <div className="readout">
      <label>{label}</label>
      <b>{value}</b>
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return <p className="empty">{text}</p>
}
