import type { ReactNode } from 'react'
import type { EventLogEntry } from '../../../shared/event-log'
import { cockpitFeedLines } from '../../../shared/cockpit-feed'
import { pct } from './dash'
import { Icon } from './icons'

export function MfdPanel({ title, icon, badge, children }: { title: string; icon: string; badge?: string; children: ReactNode }) {
  return (
    <section className="mfd-panel">
      <svg className="mfd-frame" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polygon className="outer" points="4,1.2 96,1.2 98.8,8 98.8,92 96,98.8 4,98.8 1.2,92 1.2,8" />
        <polygon className="inner" points="6,3.4 94,3.4 96.6,9.2 96.6,90.8 94,96.6 6,96.6 3.4,90.8 3.4,9.2" />
        <polyline className="corner" points="4,12 4,4 12,4" />
        <polyline className="corner" points="88,4 96,4 96,12" />
        <polyline className="corner" points="96,88 96,96 88,96" />
        <polyline className="corner" points="12,96 4,96 4,88" />
      </svg>
      <header>
        <span className="slash">///</span>
        <Icon name={icon} />
        <b>{title}</b>
        {badge ? <em>{badge}</em> : null}
      </header>
      <div className="mfd-panel-body">{children}</div>
    </section>
  )
}

export function ArcGauge({ label, value }: { label: string; value: number | null }) {
  const ratio = value == null ? 0 : Math.max(0, Math.min(1, value))
  const radius = 28
  const circ = Math.PI * radius
  return (
    <div className={`arc-gauge ${value == null ? 'empty' : ''}`}>
      <svg viewBox="0 0 80 58" aria-hidden="true">
        <path className="track" d="M12 42 A28 28 0 0 1 68 42" />
        <path
          className="fill"
          d="M12 42 A28 28 0 0 1 68 42"
          strokeDasharray={`${circ * ratio} ${circ}`}
        />
        <text x="40" y="40">{pct(value)}</text>
      </svg>
      <span>{label}</span>
    </div>
  )
}

export function PowerTriangle({ weapons, shields, engines }: { weapons: number | null; shields: number | null; engines: number | null }) {
  const tone = (value: number | null) => (value == null ? 0.22 : 0.28 + (value / 100) * 0.72)
  return (
    <svg className="power-tri" viewBox="0 0 140 128" aria-hidden="true">
      <polygon className="shell" points="70,8 128,116 12,116" />
      <polygon className="seg weapons" points="70,8 99,62 41,62" opacity={tone(weapons)} />
      <polygon className="seg shields" points="41,62 12,116 70,116" opacity={tone(shields)} />
      <polygon className="seg engines" points="99,62 128,116 70,116" opacity={tone(engines)} />
      <text x="70" y="48">WPN</text>
      <text x="40" y="100">SHD</text>
      <text x="100" y="100">ENG</text>
    </svg>
  )
}

export function CompassArc({ heading, destination, distance }: { heading: number | null; destination: string; distance: string }) {
  const ticks = Array.from({ length: 13 }, (_, index) => {
    const angle = Math.PI - (index / 12) * Math.PI
    const inner = index % 3 === 0 ? 78 : 86
    return {
      x1: 120 + Math.cos(angle) * inner,
      y1: 96 - Math.sin(angle) * inner,
      x2: 120 + Math.cos(angle) * 94,
      y2: 96 - Math.sin(angle) * 94
    }
  })
  return (
    <div className="compass-arc">
      <svg viewBox="0 0 240 118" aria-hidden="true">
        <path d="M18 96 A102 102 0 0 1 222 96" />
        {ticks.map((tick, index) => (
          <line key={index} x1={tick.x1} y1={tick.y1} x2={tick.x2} y2={tick.y2} />
        ))}
        <text x="16" y="112">W</text>
        <text x="214" y="112">E</text>
        <polygon points="120,6 128,22 112,22" />
      </svg>
      <b>{heading == null ? '—' : `${Math.round(heading).toString().padStart(3, '0')}°`}</b>
      <div className="compass-meta">
        <span>DESTINATION: {destination}</span>
        <small>{distance}</small>
      </div>
    </div>
  )
}

export function CockpitFeed({ entries, onMuteCallout }: { entries: EventLogEntry[]; onMuteCallout: (message: string) => void }) {
  const lines = cockpitFeedLines(entries)
  if (!lines.length) return <p className="muted">No voice events yet.</p>
  return (
    <div className="bridge-feed">
      {lines.map((line, index) => (
        <div key={`${line.at}-${index}`} className="feed-row">
          <Icon name={line.icon === 'alert' ? 'fuel' : line.icon === 'voice' ? 'mic' : line.icon === 'netty' ? 'feed' : 'nav'} />
          <span>{line.text}</span>
          <time>{line.time}</time>
          {line.muteable ? (
            <button type="button" onClick={() => onMuteCallout(line.text)}>Mute</button>
          ) : null}
        </div>
      ))}
    </div>
  )
}

export function statePill(value: string | null | undefined, map?: Record<string, string>): string {
  if (!value) return '—'
  return map?.[value] ?? value
}
