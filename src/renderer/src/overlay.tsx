import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import type { CopilotState } from '../../shared/types'
import { faceLabel } from '../../shared/telemetry/normalize'
import './styles.css'

function OverlayApp() {
  const [state, setState] = useState<CopilotState | null>(null)
  const [locked, setLocked] = useState(true)

  useEffect(() => {
    void window.graves.getSnapshot().then((snap) => setState(snap.state))
    const offState = window.graves.onState(setState)
    const offOverlay = window.graves.onOverlay((overlay) => setLocked(overlay.locked))
    return () => {
      offState()
      offOverlay()
    }
  }, [])

  const shields = state?.shields
  return (
    <div className={`hud ${locked ? 'locked' : 'unlocked'}`}>
      <div className="hud-bar">
        <strong>GRAVES HUD</strong>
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
          <b>{state?.flight?.masterMode ?? '—'}</b>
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
