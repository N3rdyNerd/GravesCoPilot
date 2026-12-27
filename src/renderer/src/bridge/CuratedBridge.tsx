import type { CopilotState, ReflexMode, VoicePhase } from '../../../shared/types'
import type { EventLogEntry } from '../../../shared/event-log'
import type { BridgeModeId } from '../../../shared/types'
import { QUICK_COMMANDS } from '../../../shared/bridge'
import { RunTracker } from './RunTracker'
import { dash, heading, meters, pct, topWarning } from './dash'
import { balancePower, maxPower } from '../../../shared/power'
import { powerReadout } from '../../../shared/power-readout'
import { ArcGauge, CockpitFeed, MfdPanel, PowerTriangle, statePill } from './MfdChrome'
import { NettyStage } from './NettyStage'
import { Icon } from './icons'

const GEAR: Record<string, string> = { DEPLOYED: 'DOWN', DEPLOYING: 'DOWN', RETRACTED: 'UP', RETRACTING: 'UP' }
const VTOL: Record<string, string> = { DEPLOYED: 'ON', RETRACTED: 'OFF', DEPLOYING: 'ON', RETRACTING: 'OFF' }
const DOORS: Record<string, string> = { OPENED: 'OPEN', CLOSED: 'CLOSED' }
const LOCKS: Record<string, string> = { LOCKED: 'LOCKED', UNLOCKED: 'OPEN' }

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
  reducedMotion,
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
  reducedMotion: boolean
  onCommandChange: (value: string) => void
  onSend: () => void
  onTrigger: (action: string) => void
  onCommand: (phrase: string) => void
  onMuteCallout: (id: string) => void
}) {
  const flight = state?.flight
  const power = state?.power
  const readout = powerReadout({
    allocationLive: Boolean(power?.allocationLive),
    allocation: power?.allocation ?? null,
    pendingLabel: power?.pendingLabel ?? null
  })
  const warning = topWarning(state?.warnings, state?.fuel?.hydrogen, false)
  const link = state?.context === 'pilot' || state?.context === 'turret' ? 'SHIP LINK ACTIVE' : 'SHIP LINK STANDBY'
  const listen = markArmed ? 'ARMED' : voicePhase === 'listening' ? 'LISTENING' : voicePhase === 'speaking' ? 'SPEAKING' : 'STANDBY'
  const faces = state?.shields?.faces.length ? state.shields.faces : [null, null, null, null]
  const faceNames = ['FORE', 'AFT', 'PORT', 'STARBOARD']

  return (
    <div className={`orbit-mfd ship-mfd mode-${mode}`} data-mode={mode}>
      <div className="mfd-col left">
        {mode === 'nav' ? (
          <MfdPanel title="QUANTUM DRIVE" icon="quantum">
            <div className="hero-stat quantum-hero"><span>STATE</span><b>{dash(state?.quantum?.state)}</b></div>
            <Meter label="Spool" value={state?.quantum?.spoolRatio ?? null} />
            <div className="kv"><span>Destination</span><b>{dash(state?.quantum?.destination)}</b></div>
            <div className="kv"><span>ETA</span><b>{state?.quantum?.etaSeconds == null ? '—' : `${Math.round(state.quantum.etaSeconds)} s`}</b></div>
            <div className="kv"><span>Remaining</span><b>{meters(state?.quantum?.remainingDistanceM)}</b></div>
          </MfdPanel>
        ) : (
          <MfdPanel title="POWER ALLOCATION" icon="power">
            <div className="power-layout">
              <PowerTriangle weapons={readout.weapons} shields={readout.shields} engines={readout.engines} />
              <div className="power-meters">
                <Meter icon="power" label="Weapons" value={readout.weapons == null ? null : readout.weapons / 100} />
                <Meter icon="shield" label="Shields" value={readout.shields == null ? null : readout.shields / 100} />
                <Meter icon="flight" label="Engines" value={readout.engines == null ? null : readout.engines / 100} />
              </div>
              {readout.status ? <p className="power-pending">{readout.status}</p> : null}
            </div>
            <div className="preset-row">
              <span className="preset-label">ACTIVE PRESETS</span>
              <button onClick={() => void window.graves.setPower(balancePower())}><Icon name="check" /> BALANCED</button>
              <button onClick={() => void window.graves.setPower(maxPower('weapons'))}><Icon name="systems" /> COMBAT</button>
              <button onClick={() => void window.graves.setPower(maxPower('engines'))}><Icon name="flight" /> TRAVEL</button>
              <button onClick={() => onCommand('stealth mode')}><Icon name="nav" /> STEALTH</button>
            </div>
          </MfdPanel>
        )}
        {mode === 'scm-combat' ? (
          <MfdPanel title="WEAPONS" icon="systems">
            <div className="kv"><span>Preset</span><b>{dash(state?.weapons?.presetName)}</b></div>
            <div className="kv"><span>Guns</span><b>{state?.weapons ? String(state.weapons.weapons.length) : '—'}</b></div>
            <div className="kv"><span>Countermeasures</span><b>{state?.weapons ? String(state.weapons.countermeasures.reduce((sum, item) => sum + item.amount, 0)) : '—'}</b></div>
            <div className="preset-row">
              <button onClick={() => onTrigger('v_weapon_countermeasure_burst')}>DECOY</button>
              <button onClick={() => onTrigger('v_weapon_countermeasure_burst')}>NOISE</button>
              <button onClick={() => onCommand('power to shields')}>MAX SHLD</button>
            </div>
          </MfdPanel>
        ) : mode === 'mining' || mode === 'salvage' || mode === 'cargo' ? (
          <MfdPanel title={mode === 'mining' ? 'MINING RUN' : mode === 'salvage' ? 'SALVAGE RUN' : 'CARGO RUN'} icon="contract">
            <RunTracker kind={mode} />
          </MfdPanel>
        ) : (
          <MfdPanel title="FLIGHT" icon="flight">
            <div className="flight-grid">
              <Hero icon="flight" label="SPEED" value={flight?.speed == null ? '—' : `${Math.round(flight.speed)} m/s`} />
              <Hero icon="power" label="BOOST" value={pct(flight?.boostReserves)} bar={flight?.boostReserves ?? null} />
              <Hero icon="nav" label="ALTITUDE" value={meters(flight?.altitude)} />
              <Hero icon="heading" label="HEADING" value={heading(flight?.heading)} />
            </div>
          </MfdPanel>
        )}
        <MfdPanel title="PILOT VITALS" icon="heart">
          <div className="vital-strip">
            <Hero icon="heart" label="HEALTH" value={pct(state?.vitals?.health.ratio)} bar={state?.vitals?.health.ratio ?? null} />
            <Hero icon="oxygen" label="OXYGEN" value={pct(state?.vitals?.oxygen.ratio)} bar={state?.vitals?.oxygen.ratio ?? null} />
            <Hero icon="heart" label="HEART" value={state?.vitals?.heartRate == null ? '—' : `${Math.round(state.vitals.heartRate)} bpm`} />
          </div>
        </MfdPanel>
      </div>

      <div className="mfd-center">
        <NettyStage
          phase={markArmed ? 'armed' : voicePhase}
          keyphrase={keyphrase}
          markArmed={markArmed}
          link={link}
          status={listen}
          source={simulator ? 'SIMULATOR' : 'LIVE'}
          fps={fps}
          reducedMotion={reducedMotion}
        />
        {mode === 'nav' && (
          <MfdPanel title="NETTY QUICK COMMANDS" icon="feed">
            <div className="preset-row wrap">
              {QUICK_COMMANDS.map((phrase) => (
                <button key={phrase} onClick={() => onCommand(phrase)}>{phrase}</button>
              ))}
            </div>
          </MfdPanel>
        )}
        <MfdPanel title="SHIP CONTROLS" icon="gear">
          <div className="ship-controls">
            <Control icon="gear" label="GEAR" state={statePill(flight?.gear, GEAR)} onClick={() => onTrigger('v_toggle_landing_system')} />
            <Control icon="vtol" label="VTOL" state={statePill(flight?.vtol, VTOL)} onClick={() => onTrigger('v_vtol_toggle')} />
            <Control icon="lights" label="LIGHTS" state={flight?.lights == null ? '—' : flight.lights ? 'ON' : 'OFF'} onClick={() => onTrigger('v_lights')} />
            <Control icon="doors" label="DOORS" state={statePill(flight?.doorsOpen, DOORS)} onClick={() => onTrigger('v_toggle_all_doors')} />
            <Control icon="lock" label="LOCKS" state={statePill(flight?.doorsLocked, LOCKS)} onClick={() => onTrigger('v_toggle_all_doorlocks')} />
            <Control icon="dock" label="DOCKING" state="—" onClick={() => onTrigger('v_docking_request')} />
          </div>
        </MfdPanel>
      </div>

      <div className="mfd-col right">
        <MfdPanel title="SHIELDS" icon="shield">
          <div className="arc-row">
            {faces.slice(0, 4).map((face, index) => (
              <ArcGauge key={faceNames[index]} label={faceNames[index] ?? `FACE ${index + 1}`} value={face} />
            ))}
          </div>
          <Meter icon="shield" label="Hull" value={state?.vehicle?.hull ?? null} />
        </MfdPanel>
        <MfdPanel title="FUEL" icon="fuel">
          <Meter icon="fuel" label="Hydrogen" value={state?.fuel?.hydrogen ?? null} warn={(state?.fuel?.hydrogen ?? 1) <= 0.25} crit={(state?.fuel?.hydrogen ?? 1) <= 0.1} />
          <Meter icon="quantum" label="Quantum" value={state?.fuel?.quantum ?? null} warn={(state?.fuel?.quantum ?? 1) <= 0.25} crit={(state?.fuel?.quantum ?? 1) <= 0.1} />
        </MfdPanel>
        <MfdPanel title="SHIP SYSTEMS" icon="systems">
          <Sys icon="power" label="Powerplants" on={power?.powerplants ?? null} />
          <Sys icon="oxygen" label="Life Support" on={power?.lifeSupport ?? null} />
          <Sys icon="flight" label="Engines" on={power?.engines ?? null} />
          <Sys icon="systems" label="Weapons" on={power?.weapons ?? null} />
          <Sys icon="shield" label="Shields" on={power?.shields ?? null} />
          <Sys icon="temp" label="Coolers" on={power?.coolers ?? null} />
        </MfdPanel>
        <MfdPanel title="CONTRACTS" icon="contract" badge={state?.contract?.tracked ? '1' : '0'}>
          {state?.contract?.tracked ? (
            <div className="contract-card">
              <Icon name="contract" />
              <div>
                <strong>{state.contract.title ?? 'Tracked contract'}</strong>
                <p>{state.contract.objective ?? '—'}</p>
                <small>{state.contract.objectivesCompleted ?? '—'} / {state.contract.objectivesTotal ?? '—'}</small>
              </div>
            </div>
          ) : (
            <p className="muted">No tracked contract</p>
          )}
        </MfdPanel>
        <MfdPanel title="EVENT / VOICE FEED" icon="feed">
          <CockpitFeed entries={eventLog} onMuteCallout={onMuteCallout} />
        </MfdPanel>
      </div>

      <BottomBar warning={warning} command={command} onCommandChange={onCommandChange} onSend={onSend} />
    </div>
  )
}

export function BottomBar({
  warning,
  command,
  onCommandChange,
  onSend
}: {
  warning: string
  command: string
  onCommandChange: (value: string) => void
  onSend: () => void
}) {
  const tone = warning.includes('NOMINAL') ? 'ok' : /LOW|CRITICAL|DAMAGE|DOWN/i.test(warning) ? 'crit' : 'warn'
  return (
    <div className="mfd-bottom">
      <div className={`status-pill ${tone}`}>
        <Icon name={tone === 'ok' ? 'check' : 'warning'} />
        {warning}
      </div>
      <form
        className="command-netty"
        onSubmit={(event) => {
          event.preventDefault()
          onSend()
        }}
      >
        <span className="mic-wave" aria-hidden="true">
          <Icon name="mic" />
          <i /><i /><i /><i />
        </span>
        <input value={command} onChange={(event) => onCommandChange(event.target.value)} placeholder="Command Netty..." />
        <button type="submit" aria-label="Send"><Icon name="send" /></button>
      </form>
    </div>
  )
}

function Meter({ icon, label, value, warn, crit }: { icon?: string; label: string; value: number | null; warn?: boolean; crit?: boolean }) {
  return (
    <div className={`mfd-bar ${icon ? 'with-icon' : ''} ${crit ? 'crit' : warn ? 'warn' : ''}`}>
      {icon ? <Icon name={icon} /> : null}
      <span>{label}</span>
      <i><em style={{ width: `${Math.max(0, Math.min(100, (value ?? 0) * 100))}%` }} /></i>
      <b>{pct(value)}</b>
    </div>
  )
}

function Hero({ icon, label, value, bar }: { icon: string; label: string; value: string; bar?: number | null }) {
  return (
    <div className="hero-tile">
      <Icon name={icon} />
      <span>{label}</span>
      <b>{value}</b>
      {bar !== undefined ? <i><em style={{ width: `${Math.max(0, Math.min(100, (bar ?? 0) * 100))}%` }} /></i> : null}
    </div>
  )
}

function Sys({ icon, label, on }: { icon: string; label: string; on: boolean | null }) {
  return (
    <div className="sys-row">
      <Icon name={icon} />
      <span>{label}</span>
      <i className={on == null ? 'muted' : on ? 'ok' : 'off'} />
      <b className={on == null ? 'muted' : on ? 'ok' : 'off'}>{on == null ? '—' : on ? 'ONLINE' : 'OFFLINE'}</b>
    </div>
  )
}

function Control({ icon, label, state, onClick }: { icon: string; label: string; state: string; onClick: () => void }) {
  return (
    <button className="ship-control" onClick={onClick}>
      <Icon name={icon} />
      <span>{label}</span>
      <b className="state-pill">{state}</b>
    </button>
  )
}
