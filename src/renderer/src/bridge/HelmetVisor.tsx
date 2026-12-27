import type { CopilotState, ReflexMode, VoicePhase } from '../../../shared/types'
import type { EventLogEntry } from '../../../shared/event-log'
import { reflexModeLabel } from '../../../shared/reflex'
import { dash, meters, pct, topWarning } from './dash'
import { CockpitFeed, CompassArc, MfdPanel } from './MfdChrome'
import { BottomBar } from './CuratedBridge'
import { NettyStage } from './NettyStage'
import { Icon } from './icons'

export function HelmetVisor({
  mode,
  state,
  voicePhase,
  keyphrase,
  markArmed,
  reflexMode,
  simulator,
  fps,
  eventLog,
  command,
  reducedMotion,
  onCommandChange,
  onSend,
  onReflex,
  onTrigger,
  onMuteCallout
}: {
  mode: 'on-foot' | 'fps-combat'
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
  onReflex: (mode: ReflexMode) => void
  onTrigger: (action: string) => void
  onMuteCallout: (id: string) => void
}) {
  const vitals = state?.vitals
  const combat = mode === 'fps-combat'
  const warning = topWarning(
    [
      vitals?.oxygen.ratio != null && vitals.oxygen.ratio <= 0.25 ? 'Oxygen low' : '',
      vitals?.health.ratio != null && vitals.health.ratio <= 0.4 ? 'Health low' : '',
      vitals?.radiation != null && vitals.radiation >= 0.4 ? 'Radiation' : ''
    ].filter(Boolean),
    null,
    true
  )
  const listen = markArmed ? 'ARMED' : voicePhase === 'listening' ? 'LISTENING' : voicePhase === 'speaking' ? 'SPEAKING' : 'STANDBY'
  const done = state?.contract?.objectivesCompleted
  const total = state?.contract?.objectivesTotal
  const progress = done != null && total ? done / total : null

  return (
    <div className={`orbit-mfd visor-mfd ${combat ? 'tactical' : ''}`}>
      <div className="mfd-col left">
        <MfdPanel title="SUIT VITALS" icon="suit">
          <div className="suit-body">
            <svg viewBox="0 0 90 180" className="suit-silhouette" aria-hidden="true">
              <ellipse cx="45" cy="18" rx="14" ry="16" />
              <path className="visor" d="M33 14 h24 a9 9 0 0 1 0 14 h-24 a9 9 0 0 1 0-14z" />
              <path d="M38 34 h14 v6 h-14z" />
              <path d="M28 40 h34 l12 18 -5 12 h-9 l-1 8 h-28 l-1-8 h-9 l-5-12z" />
              <path d="M36 48 h18 v16 h-18z" />
              <path d="M22 58 l-14 10 v30 h9 l7-24" />
              <path d="M68 58 l14 10 v30 h-9 l-7-24" />
              <path d="M18 88 h8 v10 h-8z" />
              <path d="M64 88 h8 v10 h-8z" />
              <path d="M32 86 h26 l3 20 h-32z" />
              <path d="M34 106 l-7 54 h13 l7-42" />
              <path d="M56 106 l7 54 h-13 l-7-42" />
              <path d="M26 160 h18 v10 h-18z" />
              <path d="M46 160 h18 v10 h-18z" />
            </svg>
            <div>
              <Vital icon="heart" label="Health" value={pct(vitals?.health.ratio)} bar={vitals?.health.ratio ?? null} />
              <Vital icon="oxygen" label="Oxygen" value={pct(vitals?.oxygen.ratio)} bar={vitals?.oxygen.ratio ?? null} />
              <Vital icon="heart" label="Heart" value={vitals?.heartRate == null ? '—' : `${Math.round(vitals.heartRate)} bpm`} bar={null} />
              <Vital icon="temp" label="Body temp" value={vitals?.bodyTemp.current == null ? '—' : `${vitals.bodyTemp.current.toFixed(1)}°C`} bar={vitals?.bodyTemp.ratio ?? null} />
            </div>
          </div>
        </MfdPanel>
        <MfdPanel title="ENVIRONMENT" icon="temp">
          <div className="env-grid">
            <Env icon="oxygen" label="PRESSURE" value={vitals?.pressure == null ? '—' : `${vitals.pressure.toFixed(2)} atm`} bar={null} />
            <Env icon="temp" label="TEMPERATURE" value={vitals?.externalTemp == null ? '—' : `${vitals.externalTemp.toFixed(1)}°C`} bar={null} />
            <Env icon="rad" label="RADIATION" value={vitals?.radiation == null ? '—' : `${vitals.radiation.toFixed(2)}`} bar={vitals?.radiation ?? null} />
            <Env icon="nav" label="GRAVITY" value={vitals?.gravity == null ? '—' : `${vitals.gravity.toFixed(2)} G`} bar={null} />
          </div>
        </MfdPanel>
        <MfdPanel title="EQUIPMENT" icon="medpen">
          <div className="equip-grid">
            <Equip icon="medpen" label="MEDPEN" onClick={() => onTrigger('v_medpen')} />
            <Equip icon="lights" label="FLASHLIGHT" onClick={() => onTrigger('v_flashlight')} />
            <Equip icon="suit" label="HELMET" onClick={() => onTrigger('v_helmet_toggle')} />
            <Equip icon="contract" label="MOBIGLAS" onClick={() => onTrigger('mobiglas')} />
          </div>
        </MfdPanel>
      </div>

      <div className="mfd-center">
        <NettyStage
          phase={markArmed ? 'armed' : voicePhase}
          keyphrase={keyphrase}
          markArmed={markArmed}
          link="VISOR LINK ACTIVE"
          status={combat ? 'FPS COMBAT' : listen}
          source={simulator ? 'SIMULATOR' : 'LIVE'}
          fps={fps}
          reducedMotion={reducedMotion}
        />
        {combat && (
          <MfdPanel title="MEDPEN REFLEX" icon="medpen">
            <div className="preset-row">
              {(['off', 'confirm', 'auto'] as const).map((entry) => (
                <button key={entry} className={reflexMode === entry ? 'on' : ''} onClick={() => onReflex(entry)}>
                  {reflexModeLabel(entry).replace('REFLEX: ', '')}
                </button>
              ))}
            </div>
            <button className="visor-medpen" onClick={() => onTrigger('v_medpen')}>USE MEDPEN</button>
          </MfdPanel>
        )}
        <MfdPanel title="PERSONAL NAV" icon="nav">
          <CompassArc
            heading={state?.flight?.heading ?? null}
            destination={dash(state?.quantum?.destination)}
            distance={meters(state?.quantum?.remainingDistanceM)}
          />
        </MfdPanel>
      </div>

      <div className="mfd-col right">
        <MfdPanel title="CONTRACT" icon="contract" badge={state?.contract?.tracked ? `${done ?? '—'} / ${total ?? '—'}` : '0'}>
          <div className="contract-card">
            <Icon name="contract" />
            <div>
              <strong>{state?.contract?.title ?? 'No contract tracked'}</strong>
              <p>{state?.contract?.objective ?? '—'}</p>
            </div>
          </div>
          <div className="mfd-bar">
            <span>Progress</span>
            <i><em style={{ width: `${Math.max(0, Math.min(100, (progress ?? 0) * 100))}%` }} /></i>
            <b>{progress == null ? '—' : `${Math.round(progress * 100)}%`}</b>
          </div>
          <ul className="objective-list">
            <li className={done != null && done > 0 ? 'done' : ''}>
              <Icon name={done != null && done > 0 ? 'check' : 'dot'} />
              {state?.contract?.objective ?? 'No objective published'}
            </li>
          </ul>
        </MfdPanel>
        <MfdPanel title="SUIT SYSTEMS" icon="suit">
          <Sys icon="suit" label="Helmet" value="—" />
          <Sys icon="oxygen" label="Life Support" value={state?.power?.lifeSupport == null ? '—' : state.power.lifeSupport ? 'ONLINE' : 'OFFLINE'} ok={state?.power?.lifeSupport ?? null} />
          <Sys icon="power" label="Suit Power" value="—" />
          <Sys icon="feed" label="Comms" value="—" />
          <Sys icon="nav" label="Locomotion" value={dash(state?.locomotion)} />
          <Sys icon="location" label="Location" value={dash(vitals?.location)} />
          <Sys icon="oxygen" label="Breathable" value={vitals?.breathable == null ? '—' : vitals.breathable ? 'YES' : 'NO'} ok={vitals?.breathable ?? null} />
        </MfdPanel>
        <MfdPanel title="EVENT / VOICE FEED" icon="feed">
          <CockpitFeed entries={eventLog} onMuteCallout={onMuteCallout} />
        </MfdPanel>
      </div>

      <BottomBar warning={warning} command={command} onCommandChange={onCommandChange} onSend={onSend} />
    </div>
  )
}

function Vital({ icon, label, value, bar }: { icon: string; label: string; value: string; bar: number | null }) {
  return (
    <div className="vital-line">
      <Icon name={icon} />
      <span>{label}</span>
      <b>{value}</b>
      {bar != null ? <i><em style={{ width: `${Math.max(0, Math.min(100, bar * 100))}%` }} /></i> : <i className="empty" />}
    </div>
  )
}

function Env({ icon, label, value, bar }: { icon: string; label: string; value: string; bar: number | null }) {
  return (
    <div className="env-tile">
      <Icon name={icon} />
      <span>{label}</span>
      <b>{value}</b>
      {bar != null ? <i><em style={{ width: `${Math.max(0, Math.min(100, bar * 100))}%` }} /></i> : null}
    </div>
  )
}

function Equip({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <button className="equip-btn" onClick={onClick}>
      <Icon name={icon} />
      <span>{label}</span>
      <b className="state-pill">—</b>
    </button>
  )
}

function Sys({ icon, label, value, ok }: { icon: string; label: string; value: string; ok?: boolean | null }) {
  return (
    <div className="sys-row">
      <Icon name={icon} />
      <span>{label}</span>
      <i className={ok == null ? 'muted' : ok ? 'ok' : 'off'} />
      <b className={ok == null ? 'muted' : ok ? 'ok' : 'off'}>{value}</b>
    </div>
  )
}
