import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { AppConfig, CopilotState, VoicePhase } from '../../shared/types'
import { faceLabel } from '../../shared/telemetry/normalize'
import { VoiceOrb } from './components/VoiceOrb'
import { hazardActive } from './modules/Modules'
import { deriveMode, modeLabel } from '../../shared/modes'
import { applyAppearance } from './theme'
import './styles.css'

function OverlayApp() {
  const [state, setState] = useState<CopilotState | null>(null)
  const [locked, setLocked] = useState(true)
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [voicePhase, setVoicePhase] = useState<VoicePhase>('listening')

  useEffect(() => {
    void window.graves.getSnapshot().then((snap) => setState(snap.state))
    void window.graves.getConfig().then((next) => {
      setConfig(next)
      applyAppearance(next.theme, next.reducedMotion)
    })
    const offState = window.graves.onState(setState)
    const offOverlay = window.graves.onOverlay((overlay) => setLocked(overlay.locked))
    const offConfig = window.graves.onConfig((next) => {
      setConfig(next)
      applyAppearance(next.theme, next.reducedMotion)
    })
    const offVoice = window.graves.onVoicePhase(setVoicePhase)
    const offSpeak = window.graves.onSpeak(() => setVoicePhase('speaking'))
    const offMark = window.graves.onMark((next) => setVoicePhase(next.armed ? 'armed' : 'listening'))
    return () => {
      offState()
      offOverlay()
      offConfig()
      offVoice()
      offSpeak()
      offMark()
    }
  }, [])

  const shields = state?.shields
  return (
    <div className={`hud ${locked ? 'locked' : 'unlocked'} ${hazardActive(state) ? 'hazard' : ''}`}>
      <div className="hud-bar">
        <strong>O.R.B.I.T. HUD</strong>
        <VoiceOrb
          phase={voicePhase}
          compact
          keyphrase={config?.keyphrase}
          forefront={voicePhase === 'listening' || voicePhase === 'speaking' || voicePhase === 'armed' || voicePhase === 'summoned'}
        />
        <span>{state?.context ?? '—'}</span>
        <span>{state?.vehicle?.name ?? 'No ship'}</span>
        <button
          onClick={() => {
            const next = !locked
            setLocked(next)
            void window.graves.setOverlayLocked(next)
          }}
        >
          {locked ? 'Unlock' : 'Lock'}
        </button>
      </div>
      <div className="hud-grid">
        <div>
          <label>SPD</label>
          <b>{fmt(state?.flight?.speed, 0)}</b>
        </div>
        <div>
          <label>ALT</label>
          <b>{fmt(state?.flight?.altitude, 0)}</b>
        </div>
        <div>
          <label>MODE</label>
          <b>{modeLabel(deriveMode(state))}</b>
        </div>
        <div>
          <label>H2</label>
          <b>{pct(state?.fuel?.hydrogen)}</b>
        </div>
        <div>
          <label>QT</label>
          <b>{pct(state?.fuel?.quantum)}</b>
        </div>
        <div>
          <label>HULL</label>
          <b>{pct(state?.vehicle?.hull)}</b>
        </div>
      </div>
      <div className="hud-shields">
        {(shields?.faces ?? []).map((face, index) => (
          <div key={index} className={face <= 0.05 ? 'down' : ''}>
            <span>{faceLabel(index, shields?.faces.length ?? 0)}</span>
            <i style={{ width: `${Math.round(face * 100)}%` }} />
          </div>
        ))}
      </div>
    </div>
  )
}

function fmt(value: number | null | undefined, digits: number): string {
  if (value === null || value === undefined) return '—'
  return value.toFixed(digits)
}

function pct(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return `${Math.round(value * 100)}%`
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <OverlayApp />
  </StrictMode>
)
