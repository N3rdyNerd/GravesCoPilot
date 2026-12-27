import { useEffect, useRef, useState } from 'react'
import type { CopilotState, TriggerableAction } from '../../../shared/types'
import { faceLabel } from '../../../shared/telemetry/normalize'
import { num, pct } from '../format'
import { useSmoothed } from '../hooks'

export function ShieldsModule({ state, reducedMotion }: { state: CopilotState; reducedMotion: boolean }) {
  const shields = state.shields
  const previous = useRef<number[]>([])
  const [recharging, setRecharging] = useState(false)
  const level = useSmoothed(shields?.level, reducedMotion)

  useEffect(() => {
    if (!shields) return
    const rising = shields.faces.some((face, index) => face > (previous.current[index] ?? face) + 0.005)
    previous.current = [...shields.faces]
    if (!rising) return
    setRecharging(true)
    const timer = window.setTimeout(() => setRecharging(false), 900)
    return () => window.clearTimeout(timer)
  }, [shields])

  if (!shields) return <Empty text="No shield reading. Sit in a ship with a shield controller." />
  const faces = shields.faces.length ? shields.faces : [shields.level ?? 0]
  const tone = (shields.level ?? 1) <= 0.25 ? 'crit' : (shields.level ?? 1) < 0.5 ? 'warn' : ''

  return (
    <div className={`shield-wrap ${tone} ${recharging ? 'recharge' : ''}`}>
      <div className={`shield-rig ${shields.hitFace !== null ? 'hit' : ''}`}>
        <svg viewBox="0 0 200 200" className="shield-svg">
          <polygon points="100,28 148,78 132,158 68,158 52,78" className="ship-hull" />
          {faces.map((face, index) => (
            <ShieldArc key={index} index={index} count={faces.length} value={face} hit={shields.hitFace === index} />
          ))}
          {shields.hitFace !== null && <circle cx="100" cy="100" r="18" className="impact-ripple" />}
        </svg>
        <div className="shield-center">{pct(level)}</div>
      </div>
      <div className="face-list">
        {faces.map((face, index) => (
          <div
            key={index}
            className={`face ${shields.hitFace === index ? 'hit' : ''} ${face <= 0.05 ? 'down' : ''} ${face < 0.25 ? 'crit' : face < 0.5 ? 'warn' : ''}`}
          >
            <span>{faceLabel(index, faces.length)}</span>
            <b>{pct(face)}</b>
            <i style={{ width: pct(face) }} />
          </div>
        ))}
      </div>
    </div>
  )
}

function ShieldArc({ index, count, value, hit }: { index: number; count: number; value: number; hit: boolean }) {
  const paths =
    count <= 1
      ? ['M40 100 A60 60 0 1 1 160 100 A60 60 0 1 1 40 100']
      : count === 2
        ? ['M40 100 A60 60 0 0 1 160 100', 'M160 100 A60 60 0 0 1 40 100']
        : [
            'M55 48 A62 62 0 0 1 145 48',
            'M145 152 A62 62 0 0 1 55 152',
            'M42 62 A62 62 0 0 0 42 138',
            'M158 62 A62 62 0 0 1 158 138'
          ]
  const tone = value <= 0.05 ? 'down' : value < 0.25 ? 'crit' : value < 0.5 ? 'warn' : ''
  return (
    <path
      d={paths[index] ?? paths[0]}
      className={`shield-arc ${tone} ${hit ? 'hit' : ''}`}
      pathLength={100}
      strokeDasharray={`${Math.max(4, value * 100)} 100`}
    />
  )
}

export function HullModule({ state }: { state: CopilotState }) {
  if (!state.vehicle && !state.annunciators.length) {
    return <Empty text="Hull and warnings appear while you control a vehicle." />
  }
  return (
    <div>
      <Meter label="Hull integrity" value={state.vehicle?.hull ?? null} warn={0.5} crit={0.25} />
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

export function FlightModule({ state, reducedMotion }: { state: CopilotState; reducedMotion: boolean }) {
  const flight = state.flight
  const speed = useSmoothed(flight?.speed, reducedMotion)
  const boost = useSmoothed(flight?.boostReserves, reducedMotion)
  if (!flight) return <Empty text="Flight instruments appear in a pilot or driver seat." />
  const mode = flight.masterMode === 'SCM' ? 'scm' : flight.masterMode === 'STEALTH' ? 'stealth' : 'nav'
  const operator = state.operatorMode && state.operatorMode !== 'FLIGHT' ? ` · ${state.operatorMode}` : ''
  return (
    <div className={`flight-board ${mode}`}>
      <RadialGauge label="SPD" value={speed} max={1200} unit="m/s" />
      <RadialGauge label="BST" value={boost * 100} max={100} unit="%" />
      <div className="readout-grid">
        <Readout label="Altitude" value={flight.altitude === null ? 'Space / no reading' : num(flight.altitude, 0, ' m')} />
        <Readout label="VSI" value={num(flight.verticalSpeed, 1, ' m/s')} />
        <Readout label="Heading" value={num(flight.heading, 0, '°')} />
        <Readout label="Boost" value={flight.boostEngaged ? 'ENGAGED' : 'READY'} />
      </div>
      <div className={`mode-badge ${mode}`}>
        {flight.masterMode ?? 'MODE —'}
        {operator}
        {flight.masterModeSpooled === false ? ' spooling' : ''}
      </div>
    </div>
  )
}

function RadialGauge({ label, value, max, unit }: { label: string; value: number; max: number; unit: string }) {
  const ratio = Math.max(0, Math.min(1, value / max))
  const length = 220
  return (
    <div className="radial">
      <svg viewBox="0 0 120 80">
        <path d="M16 68 A44 44 0 0 1 104 68" className="radial-bg" />
        <path d="M16 68 A44 44 0 0 1 104 68" className="radial-fg" pathLength={length} strokeDasharray={`${ratio * length} ${length}`} />
      </svg>
      <div className="radial-readout">
        <label>{label}</label>
        <b>
          {value.toFixed(0)}
          <small>{unit}</small>
        </b>
      </div>
    </div>
  )
}

export function QuantumModule({ state, reducedMotion }: { state: CopilotState; reducedMotion: boolean }) {
  const qt = state.quantum
  const spool = useSmoothed(qt?.spoolRatio, reducedMotion)
  const cal = useSmoothed(qt?.calibrationRatio, reducedMotion)
  if (!qt) return <Empty text="No quantum drive on this vehicle, or you are not in a seat that reports it." />
  const active = qt.state === 'ALIGNING' || qt.state === 'TRAVELING'
  return (
    <div className={`quantum-board ${qt.state?.toLowerCase() ?? ''} ${active ? 'active' : ''}`}>
      <div className="quantum-rig">
        <svg viewBox="0 0 160 160">
          <circle cx="80" cy="80" r="62" className="q-ring outer" />
          <circle cx="80" cy="80" r="48" className="q-ring mid" pathLength={100} strokeDasharray={`${spool * 100} 100`} />
          <circle cx="80" cy="80" r="34" className="q-ring inner" pathLength={100} strokeDasharray={`${cal * 100} 100`} />
          <g className="q-reticle">
            <circle cx="80" cy="80" r="16" />
            <path d="M80 52 V64 M80 96 V108 M52 80 H64 M96 80 H108" />
          </g>
        </svg>
        <div className="quantum-center">
          <b>{shortQuantum(qt.state)}</b>
          <span>{qt.etaSeconds === null ? 'No jump' : `${Math.ceil(qt.etaSeconds)} s`}</span>
        </div>
      </div>
      <div className="stack">
        <Meter label="Spool" value={qt.spoolRatio} />
        <Meter label="Calibration" value={qt.calibrationRatio} />
        <Readout label="Destination" value={qt.destination ?? 'None'} />
      </div>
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

const SWITCHBOARD: Array<{ label: string; action: string; active?: (state: CopilotState) => boolean }> = [
  { label: 'GEAR', action: 'v_toggle_landing_system', active: (state) => state.flight?.gear === 'DEPLOYED' || state.flight?.gear === 'DEPLOYING' },
  { label: 'VTOL', action: 'v_vtol_toggle' },
  { label: 'LIGHTS', action: 'v_lights', active: (state) => Boolean(state.flight?.lights) },
  { label: 'DOORS', action: 'v_toggle_all_doors', active: (state) => state.flight?.doorsOpen === 'OPENED' },
  { label: 'LOCKS', action: 'v_toggle_all_doorlocks' },
  { label: 'DOCKING', action: 'v_docking_request' },
  { label: 'COUPLED', action: 'v_ifcs_vector_decoupling_toggle' },
  { label: 'CRUISE', action: 'v_ifcs_cruise_control_toggle' },
  { label: 'LIMITER', action: 'v_ifcs_speed_limiter_toggle' },
  { label: 'G-SAFE', action: 'v_ifcs_gsafe_toggle' },
  { label: 'NVG', action: 'v_light_amplification_toggle' },
  { label: 'STARMAP', action: 'mobiglas' },
  { label: 'PING', action: 'v_radar_ping' }
]

export function ActionsModule({
  actions,
  state,
  onTrigger
}: {
  actions: TriggerableAction[]
  state: CopilotState
  onTrigger: (name: string) => void
}) {
  if (!actions.length) return <Empty text="No triggerable actions yet. Connect with Game Telemetry Actions enabled, or use Simulator Mode." />
  return (
    <div className="switchboard">
      {SWITCHBOARD.map((entry) => (
        <button
          key={entry.action}
          className={`rocker ${entry.active?.(state) ? 'on' : ''}`}
          onClick={() => onTrigger(entry.action)}
        >
          <i />
          <span>{entry.label}</span>
        </button>
      ))}
    </div>
  )
}

export function CrimeStatModule({ state }: { state: CopilotState }) {
  const vitals = state.vitals
  if (!vitals) return <Empty text="CrimeStat appears once your character is in the universe." />
  const level = vitals.crimeStat ?? 0
  const threat = level <= 0 ? 'clean' : level >= 3 ? 'high' : 'wanted'
  return (
    <div className={`crime-board ${threat}`}>
      <div className="crime-level">
        <span>CS {level}</span>
        <b>{crimeLabel(level)}</b>
      </div>
      <div className="crime-pips" aria-label={`CrimeStat ${level} of 5`}>
        {[1, 2, 3, 4, 5].map((pip) => (
          <i key={pip} className={pip <= level ? 'on' : ''} />
        ))}
      </div>
      <div className={`crime-badge ${threat}`}>{level === 0 ? 'Clean record' : level >= 3 ? 'High threat' : 'Wanted'}</div>
      <Readout label="Jurisdiction" value={vitals.jurisdiction ?? 'None'} />
      <Readout label="Location" value={vitals.location ?? 'Unknown'} />
    </div>
  )
}

export function ContractModule({ state }: { state: CopilotState }) {
  const contract = state.contract
  if (!contract?.tracked) {
    return (
      <div className="contract-board empty-contract">
        <Empty text="No tracked contract in telemetry. Accept a contract and track it on the HUD." />
        <p className="help">Live 5.0 fields: title, giver, current objective, completed/total objectives, timeout. Payout and a separate contract location are not in the telemetry schema.</p>
      </div>
    )
  }
  const remaining = contract.endsAtUnixMs === null ? null : Math.max(0, contract.endsAtUnixMs - Date.now())
  return (
    <div className="contract-board">
      <div className="contract-title">
        <b>{contract.title ?? 'Tracked contract'}</b>
        <span>{contract.giverName ?? 'Unknown giver'}</span>
      </div>
      <Readout label="Objective" value={contract.objective ?? 'No visible objective'} />
      <Readout
        label="Progress"
        value={
          contract.objectivesTotal === null
            ? '—'
            : `${contract.objectivesCompleted ?? 0} / ${contract.objectivesTotal}`
        }
      />
      <Readout label="Timeout" value={remaining === null ? 'No time limit' : formatRemain(remaining)} />
      <Readout label="Contract id" value={contract.contractId ?? '—'} />
      <p className="help">Payout is not exposed by Star Citizen 5.0 telemetry. Location is your current position, not a contract waypoint.</p>
      <Readout label="You are at" value={state.vitals?.location ?? 'Unknown'} />
    </div>
  )
}

function crimeLabel(level: number): string {
  if (level <= 0) return 'Clean'
  if (level === 1) return 'Misdemeanor'
  if (level === 2) return 'Felony'
  if (level === 3) return 'High Threat'
  if (level === 4) return 'High Threat'
  return 'High Threat'
}

function formatRemain(ms: number): string {
  const total = Math.ceil(ms / 1000)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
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

function shortQuantum(state: string | null): string {
  if (!state) return '—'
  if (state === 'TRAVELING') return 'JUMP'
  if (state === 'ALIGNING') return 'LOCK'
  if (state === 'COOLDOWN') return 'COOL'
  return state
}

export function hazardActive(state: CopilotState | null): boolean {
  if (!state) return false
  if ((state.shields?.level ?? 1) <= 0.01) return true
  if ((state.vehicle?.hull ?? 1) <= 0.25) return true
  if ((state.vitals?.oxygen.ratio ?? 1) <= 0.25) return true
  if ((state.vitals?.radiation ?? 0) >= 0.4) return true
  if (Math.abs(state.flight?.gCurrent ?? state.vitals?.gravity ?? 0) >= 6) return true
  return state.warnings.some((warning) => /master caution|shields down|hull/i.test(warning))
}
