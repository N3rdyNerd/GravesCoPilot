import type { CopilotState, ReflexMode, VoicePhase } from '../../../shared/types'
import type { EventLogEntry } from '../../../shared/event-log'
import { GROUND_SWITCHBOARDS } from '../../../shared/bridge'
import { VoiceOrb } from '../components/VoiceOrb'
import { reflexModeLabel } from '../../../shared/reflex'

function pct(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${Math.round(value * 100)}%`
}

export function HelmetVisor({
  mode,
  state,
  voicePhase,
  keyphrase,
  markArmed,
  reflexMode,
  eventLog,
  onReflex,
  onTrigger,
  onCommand
}: {
  mode: 'on-foot' | 'fps-combat'
  state: CopilotState | null
  voicePhase: VoicePhase
  keyphrase: string
  markArmed: boolean
  reflexMode: ReflexMode
  eventLog: EventLogEntry[]
  onReflex: (mode: ReflexMode) => void
  onTrigger: (action: string) => void
  onCommand: (phrase: string) => void
}) {
  const vitals = state?.vitals
  const health = vitals?.health.ratio ?? null
  const oxygen = vitals?.oxygen.ratio ?? null
  const contract = state?.contract
  const combat = mode === 'fps-combat'
  return (
    <div className={`helmet-visor ${combat ? 'tactical' : ''}`}>
      <section className="visor-col">
        <Gauge label={combat ? 'HEALTH & TRAUMA' : 'HEALTH'} value={health} />
        <Gauge label="OXYGEN" value={oxygen} />
        <div className="visor-metrics">
          <Metric label="Heart" value={vitals?.heartRate == null ? '—' : `${Math.round(vitals.heartRate)} BPM`} />
          <Metric label="Body temp" value={vitals?.bodyTemp.current == null ? '—' : `${vitals.bodyTemp.current.toFixed(1)} °C`} />
          <Metric label="Radiation" value={vitals?.radiation == null ? '—' : vitals.radiation.toFixed(2)} />
          {!combat && <Metric label="G-Load" value={state?.flight?.gCurrent == null && vitals?.gravity == null ? '—' : `${(state?.flight?.gCurrent ?? vitals?.gravity ?? 0).toFixed(1)} G`} />}
        </div>
      </section>
      <section className="visor-center">
        <div className="visor-core">
          <VoiceOrb phase={markArmed ? 'armed' : voicePhase} keyphrase={keyphrase} forefront={markArmed || voicePhase === 'speaking' || voicePhase === 'summoned'} />
          <span className="visor-listen">{voicePhase === 'listening' ? 'Listening' : voicePhase}</span>
          <b>{combat ? 'FPS Combat' : 'On-Foot'}</b>
        </div>
        {combat ? (
          <div className="visor-card">
            <span>MEDPEN REFLEX</span>
            <div className="visor-reflex">
              {(['off', 'confirm', 'auto'] as const).map((entry) => (
                <button key={entry} className={reflexMode === entry ? 'on' : ''} onClick={() => onReflex(entry)}>{entry.toUpperCase()}</button>
              ))}
            </div>
            <button className="visor-medpen" onClick={() => onTrigger('v_medpen')}>USE MEDPEN</button>
          </div>
        ) : (
          <div className="visor-card">
            <span>ACTIVE CONTRACT</span>
            <strong>{contract?.title ?? 'No contract tracked'}</strong>
            <p>{contract?.objective ?? 'Objective appears when a contract is tracked.'}</p>
            <p>{contract?.objectivesCompleted ?? 0} / {contract?.objectivesTotal ?? 0}</p>
          </div>
        )}
        <div className="visor-strip">
          <Metric label="Location" value={vitals?.location ?? 'Unknown'} />
          <Metric label="CrimeStat" value={vitals?.crimeStat == null ? '—' : String(vitals.crimeStat)} />
          {!combat && <Metric label="aUEC" value={vitals?.uec == null ? '—' : vitals.uec.toLocaleString()} />}
        </div>
      </section>
      <section className="visor-col">
        {combat ? (
          <div className="visor-card">
            <span>MISSION OBJECTIVE</span>
            <strong>{contract?.title ?? 'No contract tracked'}</strong>
            <p>{contract?.objective ?? 'No objective in the current frame.'}</p>
          </div>
        ) : (
          <div className="visor-card">
            <span>ITINERARY / ROUTE</span>
            <strong>{state?.quantum?.destination ?? vitals?.location ?? 'No route set'}</strong>
          </div>
        )}
        <div className="visor-card visor-feed">
          <span>{combat ? 'TACTICAL ALERTS & VOICE' : 'VOICE & ALERT FEED'}</span>
          {(eventLog.slice(0, 5).length ? eventLog.slice(0, 5) : [{ at: 0, kind: 'mic' as const, message: 'No voice events yet.' }]).map((entry, index) => (
            <p key={`${entry.at}-${index}`}>{entry.message}</p>
          ))}
        </div>
        {combat && (
          <div className="visor-strip">
            <Metric label="Location" value={vitals?.location ?? 'Unknown'} />
            <Metric label="CrimeStat" value={vitals?.crimeStat == null ? '—' : String(vitals.crimeStat)} />
          </div>
        )}
      </section>
      <div className="visor-actions">
        {GROUND_SWITCHBOARDS[mode].map((button) => (
          <button
            key={button.label}
            onClick={() => {
              if (button.reflexCycle) {
                onReflex(reflexMode === 'off' ? 'confirm' : reflexMode === 'confirm' ? 'auto' : 'off')
                return
              }
              if (button.action) onTrigger(button.action)
              else if (button.command) onCommand(button.command)
            }}
          >
            {button.label === 'REFLEX' ? `REFLEX ${reflexModeLabel(reflexMode).replace('REFLEX: ', '')}` : button.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function Gauge({ label, value }: { label: string; value: number | null }) {
  const tone = value !== null && value < 0.35 ? 'crit' : value !== null && value < 0.6 ? 'warn' : ''
  return (
    <div className={`visor-gauge ${tone}`}>
      <span>{label}</span>
      <b>{pct(value)}</b>
      <i style={{ width: `${Math.max(0, Math.min(100, (value ?? 0) * 100))}%` }} />
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="visor-metric">
      <span>{label}</span>
      <b>{value}</b>
    </div>
  )
}
