import type { CopilotState, ReflexMode, VoicePhase } from '../../../shared/types'
import type { EventLogEntry } from '../../../shared/event-log'
import { VoiceOrb } from '../components/VoiceOrb'
import { reflexModeLabel } from '../../../shared/reflex'
import { dash, heading, meters, pct, topWarning } from './dash'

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

  return (
    <div className={`orbit-mfd visor-mfd ${combat ? 'tactical' : ''}`}>
      <div className="mfd-col left">
        <section className="mfd-panel suit-vitals">
          <header>SUIT VITALS</header>
          <div className="suit-body">
            <svg viewBox="0 0 80 160" className="suit-silhouette" aria-hidden="true">
              <circle cx="40" cy="18" r="12" />
              <path d="M28 34 h24 l8 28 h-10 l-4 50 h-12 l-4-50 h-10 z" />
              <path d="M22 64 h-10 v36 h8" />
              <path d="M58 64 h10 v36 h-8" />
            </svg>
            <div>
              <Bar label="Health" value={vitals?.health.ratio ?? null} />
              <Bar label="Oxygen" value={vitals?.oxygen.ratio ?? null} />
              <Stat label="Heart" value={vitals?.heartRate == null ? '—' : `${Math.round(vitals.heartRate)} bpm`} />
              <Stat label="Body temp" value={vitals?.bodyTemp.current == null ? '—' : `${vitals.bodyTemp.current.toFixed(1)}°C`} />
            </div>
          </div>
        </section>
        <section className="mfd-panel">
          <header>ENVIRONMENT</header>
          <div className="stat-grid">
            <Stat label="Temperature" value={vitals?.externalTemp == null ? '—' : `${vitals.externalTemp.toFixed(1)}°C`} />
            <Stat label="Radiation" value={vitals?.radiation == null ? '—' : `${vitals.radiation.toFixed(2)}`} />
            <Stat label="Gravity" value={vitals?.gravity == null ? '—' : `${vitals.gravity.toFixed(2)} G`} />
            <Stat label="Breathable" value={vitals?.breathable == null ? '—' : vitals.breathable ? 'YES' : 'NO'} />
          </div>
        </section>
        <section className="mfd-panel">
          <header>EQUIPMENT</header>
          <div className="equip-grid">
            <button onClick={() => onTrigger('v_medpen')}>MEDPEN</button>
            <button onClick={() => onTrigger('v_flashlight')}>FLASHLIGHT</button>
            <button onClick={() => onTrigger('v_helmet_toggle')}>HELMET</button>
            <button onClick={() => onTrigger('mobiglas')}>MOBIGLAS</button>
          </div>
        </section>
      </div>

      <div className="mfd-center">
        <div className="netty-orb-stage">
          <VoiceOrb phase={markArmed ? 'armed' : voicePhase} keyphrase={keyphrase} forefront={markArmed || voicePhase === 'speaking'} />
          <b>NETTY</b>
          <span>VISOR LINK ACTIVE</span>
          <em>{combat ? 'FPS COMBAT' : 'ON-FOOT'}</em>
          <small>{listen} · {simulator ? 'SIMULATOR' : 'LIVE'} · {fps == null ? '—' : `${Math.round(fps)} FPS`}</small>
        </div>
        {combat && (
          <section className="mfd-panel">
            <header>MEDPEN REFLEX</header>
            <div className="preset-row">
              {(['off', 'confirm', 'auto'] as const).map((entry) => (
                <button key={entry} className={reflexMode === entry ? 'on' : ''} onClick={() => onReflex(entry)}>
                  {reflexModeLabel(entry).replace('REFLEX: ', '')}
                </button>
              ))}
            </div>
            <button className="visor-medpen" onClick={() => onTrigger('v_medpen')}>USE MEDPEN</button>
          </section>
        )}
        <section className="mfd-panel personal-nav">
          <header>PERSONAL NAV</header>
          <div className="compass">
            <b>{heading(state?.flight?.heading)}</b>
            <span>{dash(state?.quantum?.destination ?? vitals?.location)}</span>
            <small>{meters(state?.quantum?.remainingDistanceM)}</small>
          </div>
        </section>
      </div>

      <div className="mfd-col right">
        <section className="mfd-panel">
          <header>CONTRACT</header>
          <strong>{state?.contract?.title ?? 'No contract tracked'}</strong>
          <p>{state?.contract?.objective ?? '—'}</p>
          <small>{state?.contract?.objectivesCompleted ?? '—'} / {state?.contract?.objectivesTotal ?? '—'}</small>
        </section>
        <section className="mfd-panel">
          <header>SUIT STATUS</header>
          <Stat label="Locomotion" value={dash(state?.locomotion)} />
          <Stat label="Location" value={dash(vitals?.location)} />
          <Stat label="CrimeStat" value={vitals?.crimeStat == null ? '—' : String(vitals.crimeStat)} />
        </section>
        <section className="mfd-panel">
          <header>EVENT / VOICE FEED</header>
          {(eventLog.slice(0, 6).length ? eventLog.slice(0, 6) : [{ at: 0, kind: 'mic' as const, message: 'No voice events yet.' }]).map((entry, index) => (
            <div key={`${entry.at}-${index}`} className="feed-row">
              <span>{entry.message}</span>
              {/High G|Oxygen|Health|Radiation/i.test(entry.message) ? (
                <button type="button" onClick={() => onMuteCallout(entry.message)}>Mute this callout</button>
              ) : null}
            </div>
          ))}
        </section>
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

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="mfd-stat">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  )
}

function Bar({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="mfd-bar">
      <span>{label}</span>
      <i><em style={{ width: `${Math.max(0, Math.min(100, (value ?? 0) * 100))}%` }} /></i>
      <b>{pct(value)}</b>
    </div>
  )
}
