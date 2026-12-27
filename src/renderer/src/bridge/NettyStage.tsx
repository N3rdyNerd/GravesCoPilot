import type { VoicePhase } from '../../../shared/types'
import { VoiceOrb } from '../components/VoiceOrb'

export function NettyStage({
  phase,
  keyphrase,
  markArmed,
  link,
  status,
  source,
  fps,
  reducedMotion
}: {
  phase: VoicePhase
  keyphrase: string
  markArmed: boolean
  link: string
  status: string
  source: string
  fps: number | null
  reducedMotion: boolean
}) {
  const live = `${source}  ·  ${fps == null ? '—' : `${Math.round(fps)} FPS`}`
  const hot = phase === 'listening' || phase === 'speaking' || phase === 'armed' || markArmed
  return (
    <div className={`netty-stage ${phase} ${hot ? 'hot' : ''} ${reducedMotion ? 'still' : ''}`}>
      <svg className="netty-rings" viewBox="0 0 360 360" aria-hidden="true">
        <defs>
          <radialGradient id="netty-core-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="var(--cyan)" stopOpacity="0.55" />
            <stop offset="55%" stopColor="var(--cyan)" stopOpacity="0.12" />
            <stop offset="100%" stopColor="var(--cyan)" stopOpacity="0" />
          </radialGradient>
          <path id="ring-text-path" d="M48,248 A148,148 0 0 0 312,248" />
        </defs>
        <circle className="halo" cx="180" cy="180" r="118" fill="url(#netty-core-glow)" />
        <circle className="ring outer" cx="180" cy="180" r="166" />
        <circle className="ring mid" cx="180" cy="180" r="146" />
        <circle className="ring inner" cx="180" cy="180" r="124" />
        <circle className="ring core" cx="180" cy="180" r="108" />
        {Array.from({ length: 60 }, (_, index) => {
          const angle = (index / 60) * Math.PI * 2 - Math.PI / 2
          const long = index % 5 === 0
          const r1 = long ? 152 : 158
          return (
            <line
              key={index}
              className={long ? 'tick long' : 'tick'}
              x1={180 + Math.cos(angle) * r1}
              y1={180 + Math.sin(angle) * r1}
              x2={180 + Math.cos(angle) * 168}
              y2={180 + Math.sin(angle) * 168}
            />
          )
        })}
        <ellipse className="orbit" cx="180" cy="180" rx="132" ry="50" />
        <ellipse className="orbit alt" cx="180" cy="180" rx="50" ry="132" />
        <circle className="orbit-dot" cx="312" cy="180" r="4" />
        <circle className="orbit-dot alt" cx="180" cy="48" r="3.2" />
        <text className="ring-label">
          <textPath href="#ring-text-path" startOffset="50%" textAnchor="middle">
            {live}
          </textPath>
        </text>
      </svg>
      <div className="netty-core">
        <VoiceOrb
          phase={markArmed ? 'armed' : phase}
          keyphrase={keyphrase}
          forefront={markArmed || phase === 'speaking' || phase === 'summoned'}
          reducedMotion={reducedMotion}
        />
        <div className={`wave ${hot ? 'hot' : ''}`}>
          {Array.from({ length: 15 }, (_, index) => (
            <i key={index} style={{ animationDelay: `${index * 55}ms` }} />
          ))}
        </div>
        <b>NETTY</b>
        <span>{link}</span>
        <em>{status}</em>
      </div>
    </div>
  )
}
