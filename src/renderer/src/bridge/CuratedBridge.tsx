import type { ReactNode } from 'react'
import type { CopilotState, ReflexMode, VoicePhase } from '../../../shared/types'
import type { EventLogEntry } from '../../../shared/event-log'
import type { BridgeModeId } from '../../../shared/types'
import { QUICK_COMMANDS } from '../../../shared/bridge'
import { VoiceOrb } from '../components/VoiceOrb'
import { RunTracker } from './RunTracker'
import { dash, heading, meters, pct, topWarning } from './dash'
import { balancePower, maxPower } from '../../../shared/power'

export function CuratedBridge({
  mode,
  state,
  voicePhase,
  keyphrase,
  markArmed,
  simulator,
  fps,
  eventLog,
  command,
  onCommandChange,
  onSend,
  onTrigger,
  onCommand,
  onMuteCallout
}: {
  mode: BridgeModeId
  state: CopilotState | null
  voicePhase: VoicePhase
  keyphrase: string
  markArmed: boolean
  reflexMode: ReflexMode
  simulator: boolean
  fps: number | null
  eventLog: EventLogEntry[]
  command: string
  onCommandChange: (value: string) => void
  onSend: () => void
  onTrigger: (action: string) => void
  onCommand: (phrase: string) => void
  onMuteCallout: (id: string) => void
}) {
  const flight = state?.flight
  const power = state?.power
  const allocation = power?.allocation
  const warning = topWarning(state?.warnings, state?.fuel?.hydrogen, false)
  const link = state?.context === 'pilot' || state?.context === 'turret' ? 'SHIP LINK ACTIVE' : 'SHIP LINK STANDBY'
  const listen = markArmed ? 'ARMED' : voicePhase === 'listening' ? 'LISTENING' : voicePhase === 'speaking' ? 'SPEAKING' : 'STANDBY'

  return (
    <div className={`orbit-mfd ship-mfd mode-${mode}`} data-mode={mode}>
      <div className="mfd-col left">
        {mode === 'nav' ? (
          <Panel title="QUANTUM DRIVE">
            <Stat label="State" value={dash(state?.quantum?.state)} />
            <Bar label="Spool" value={state?.quantum?.spoolRatio ?? null} />
            <Stat label="Destination" value={dash(state?.quantum?.destination)} />
            <Stat label="ETA" value={state?.quantum?.etaSeconds == null ? '—' : `${Math.round(state.quantum.etaSeconds)} s`} />
          </Panel>
        ) : (
          <Panel title="POWER ALLOCATION">
            <div className="power-triangle">
              <i />
              <div>
                <span>WEAPONS {allocation ? `${allocation.weapons}%` : '—'}</span>
                <span>SHIELDS {allocation ? `${allocation.shields}%` : '—'}</span>
                <span>ENGINES {allocation ? `${allocation.engines}%` : '—'}</span>
              </div>
            </div>
            <Bar label="Weapons" value={allocation ? allocation.weapons / 100 : null} />
            <Bar label="Shields" value={allocation ? allocation.shields / 100 : null} />
            <Bar label="Engines" value={allocation ? allocation.engines / 100 : null} />
            <div className="preset-row">
              <button onClick={() => void window.graves.setPower(balancePower())}>BALANCED</button>
              <button onClick={() => void window.graves.setPower(maxPower('weapons'))}>COMBAT</button>
              <button onClick={() => void window.graves.setPower(maxPower('engines'))}>TRAVEL</button>
              <button onClick={() => onCommand('stealth mode')}>STEALTH</button>
            </div>
          </Panel>
        )}
        {mode === 'scm-combat' ? (
          <Panel title="WEAPONS & COUNTERMEASURES">
            <Stat label="Preset" value={dash(state?.weapons?.presetName)} />
            <Stat label="Guns" value={state?.weapons ? String(state.weapons.weapons.length) : '—'} />
            <Stat label="CM" value={state?.weapons ? String(state.weapons.countermeasures.reduce((sum, item) => sum + item.amount, 0)) : '—'} />
            <div className="preset-row">
              <button onClick={() => onTrigger('v_weapon_countermeasure_burst')}>DECOY</button>
              <button onClick={() => onTrigger('v_weapon_countermeasure_burst')}>NOISE</button>
              <button onClick={() => onCommand('power to shields')}>MAX SHLD</button>
            </div>
          </Panel>
        ) : mode === 'mining' || mode === 'salvage' || mode === 'cargo' ? (
          <Panel title={mode === 'mining' ? 'MINING RUN' : mode === 'salvage' ? 'SALVAGE RUN' : 'CARGO RUN'}>
            <RunTracker kind={mode} />
          </Panel>
        ) : (
          <Panel title="FLIGHT">
            <div className="stat-grid">
              <Stat label="Speed" value={flight?.speed == null ? '—' : `${Math.round(flight.speed)} m/s`} />
              <Stat label="Boost" value={pct(flight?.boostReserves)} />
              <Stat label="Altitude" value={meters(flight?.altitude)} />
              <Stat label="Heading" value={heading(flight?.heading)} />
            </div>
          </Panel>
        )}
        <Panel title="PILOT VITALS" compact>
          <div className="vital-strip">
            <Stat label="Health" value={pct(state?.vitals?.health.ratio)} />
            <Stat label="Oxygen" value={pct(state?.vitals?.oxygen.ratio)} />
            <Stat label="Heart" value={state?.vitals?.heartRate == null ? '—' : `${Math.round(state.vitals.heartRate)} bpm`} />
          </div>
        </Panel>
      </div>

      <div className="mfd-center">
        <div className="netty-orb-stage">
          <VoiceOrb phase={markArmed ? 'armed' : voicePhase} keyphrase={keyphrase} forefront={markArmed || voicePhase === 'speaking' || voicePhase === 'summoned'} />
          <b>NETTY</b>
          <span>{link}</span>
          <em>{listen}</em>
          <small>{simulator ? 'SIMULATOR' : 'LIVE'} · {fps == null ? '—' : `${Math.round(fps)} FPS`}</small>
        </div>
        {mode === 'nav' && (
          <Panel title="NETTY QUICK COMMANDS">
            <div className="preset-row">
              {QUICK_COMMANDS.map((phrase) => (
                <button key={phrase} onClick={() => onCommand(phrase)}>{phrase}</button>
              ))}
            </div>
          </Panel>
        )}
        <div className="ship-controls">
          <Control label="GEAR" state={flight?.gear ?? null} onClick={() => onTrigger('v_toggle_landing_system')} />
          <Control label="VTOL" state={null} onClick={() => onTrigger('v_vtol_toggle')} />
          <Control label="LIGHTS" state={flight?.lights == null ? null : flight.lights ? 'ON' : 'OFF'} onClick={() => onTrigger('v_lights')} />
          <Control label="DOORS" state={flight?.doorsOpen ?? null} onClick={() => onTrigger('v_toggle_all_doors')} />
          <Control label="LOCKS" state={null} onClick={() => onTrigger('v_toggle_all_doorlocks')} />
          <Control label="DOCKING" state={null} onClick={() => onTrigger('v_docking_request')} />
        </div>
      </div>

      <div className="mfd-col right">
        <Panel title="SHIELDS">
          <div className="shield-faces">
            {(state?.shields?.faces.length ? state.shields.faces : [null, null, null, null]).map((face, index) => (
              <div key={index} className="shield-face">
                <span>{['FORE', 'AFT', 'PORT', 'STARBOARD'][index] ?? `FACE ${index + 1}`}</span>
                <b>{pct(face)}</b>
              </div>
            ))}
          </div>
          <Stat label="Hull" value={pct(state?.vehicle?.hull)} />
        </Panel>
        <Panel title="FUEL">
          <Bar label="Hydrogen" value={state?.fuel?.hydrogen ?? null} warn={(state?.fuel?.hydrogen ?? 1) <= 0.25} />
          <Bar label="Quantum" value={state?.fuel?.quantum ?? null} warn={(state?.fuel?.quantum ?? 1) <= 0.25} />
        </Panel>
        <Panel title="SHIP SYSTEMS">
          <Sys label="Powerplants" on={power?.powerplants ?? null} />
          <Sys label="Engines" on={power?.engines ?? null} />
          <Sys label="Weapons" on={power?.weapons ?? null} />
          <Sys label="Shields" on={power?.shields ?? null} />
          <Sys label="Coolers" on={power?.coolers ?? null} />
        </Panel>
        <Panel title="CONTRACTS">
          {state?.contract?.tracked ? (
            <>
              <strong>{state.contract.title ?? 'Tracked contract'}</strong>
              <p>{state.contract.objective ?? '—'}</p>
              <small>{state.contract.objectivesCompleted ?? '—'} / {state.contract.objectivesTotal ?? '—'}</small>
            </>
          ) : (
            <p className="muted">No tracked contract</p>
          )}
        </Panel>
        <Panel title="EVENT / VOICE FEED">
          <Feed entries={eventLog} onMuteCallout={onMuteCallout} />
        </Panel>
      </div>

      <div className="mfd-bottom">
        <div className={`status-pill ${warning.includes('NOMINAL') ? 'ok' : 'warn'}`}>{warning}</div>
        <form
          className="command-netty"
          onSubmit={(event) => {
            event.preventDefault()
            onSend()
          }}
        >
          <input value={command} onChange={(event) => onCommandChange(event.target.value)} placeholder="Command Netty..." />
          <button type="submit">➤</button>
        </form>
      </div>
    </div>
  )
}

function Panel({ title, children, compact }: { title: string; children: ReactNode; compact?: boolean }) {
  return (
    <section className={`mfd-panel ${compact ? 'compact' : ''}`}>
      <header>{title}</header>
      <div className="mfd-panel-body">{children}</div>
    </section>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="mfd-stat">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  )
}

function Bar({ label, value, warn }: { label: string; value: number | null; warn?: boolean }) {
  return (
    <div className={`mfd-bar ${warn ? 'warn' : ''}`}>
      <span>{label}</span>
      <i><em style={{ width: `${Math.max(0, Math.min(100, (value ?? 0) * 100))}%` }} /></i>
      <b>{pct(value)}</b>
    </div>
  )
}

function Sys({ label, on }: { label: string; on: boolean | null }) {
  return (
    <div className="sys-row">
      <span>{label}</span>
      <b className={on == null ? 'muted' : on ? 'ok' : 'off'}>{on == null ? '—' : on ? 'ONLINE' : 'OFFLINE'}</b>
    </div>
  )
}

function Control({ label, state, onClick }: { label: string; state: string | null; onClick: () => void }) {
  return (
    <button className="ship-control" onClick={onClick}>
      <span>{label}</span>
      <b>{state ?? '—'}</b>
    </button>
  )
}

function Feed({ entries, onMuteCallout }: { entries: EventLogEntry[]; onMuteCallout: (id: string) => void }) {
  const rows = entries.slice(0, 6)
  if (!rows.length) return <p className="muted">No voice events yet.</p>
  return (
    <div className="bridge-feed">
      {rows.map((entry, index) => (
        <div key={`${entry.at}-${index}`} className="feed-row">
          <span>{entry.message}</span>
          {entry.message.startsWith('⚠') || /High G|Shields|Hydrogen|Oxygen|Radiation/i.test(entry.message) ? (
            <button type="button" onClick={() => onMuteCallout(entry.message)}>Mute this callout</button>
          ) : null}
        </div>
      ))}
    </div>
  )
}
