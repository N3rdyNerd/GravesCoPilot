import { useEffect, useRef } from 'react'
import type { VoicePhase } from '../../../shared/types'
import { getVoiceLevel } from '../audio'

export function VoiceOrb({
  phase,
  compact = false,
  keyphrase,
  forefront = false,
  markLabel,
  markRemainingMs
}: {
  phase: VoicePhase
  compact?: boolean
  keyphrase?: string
  forefront?: boolean
  markLabel?: string | null
  markRemainingMs?: number
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const active = forefront || phase === 'listening' || phase === 'speaking' || phase === 'armed' || phase === 'summoned' || phase === 'triggered'

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    let frame = 0
    let raf = 0
    const draw = () => {
      frame += 1
      const size = canvas.width
      const mid = size / 2
      const level = phase === 'speaking' ? getVoiceLevel() : phase === 'listening' || phase === 'armed' ? 0.18 + Math.sin(frame / 12) * 0.06 : 0.08
      ctx.clearRect(0, 0, size, size)
      const armed = phase === 'armed'
      const core = armed ? '#ff6b4a' : '#5ce1ff'
      const glow = armed ? 'rgba(255, 107, 74, 0.55)' : 'rgba(92, 225, 255, 0.45)'

      ctx.beginPath()
      ctx.arc(mid, mid, mid * (0.28 + level * 0.12), 0, Math.PI * 2)
      ctx.fillStyle = core
      ctx.shadowColor = glow
      ctx.shadowBlur = 24 + level * 30
      ctx.fill()
      ctx.shadowBlur = 0

      for (let ring = 0; ring < 3; ring += 1) {
        ctx.beginPath()
        ctx.ellipse(mid, mid, mid * (0.42 + ring * 0.12), mid * (0.22 + ring * 0.08), frame / (40 + ring * 18), 0, Math.PI * 2)
        ctx.strokeStyle = armed ? 'rgba(255, 176, 92, 0.8)' : 'rgba(92, 225, 255, 0.7)'
        ctx.lineWidth = 1.4
        ctx.stroke()
      }

      const bars = compact ? 16 : 28
      for (let i = 0; i < bars; i += 1) {
        const angle = (i / bars) * Math.PI * 2 + frame / 80
        const amp = 6 + level * 22 * (0.4 + ((i * 13) % 7) / 7)
        const inner = mid * 0.5
        ctx.beginPath()
        ctx.moveTo(mid + Math.cos(angle) * inner, mid + Math.sin(angle) * inner)
        ctx.lineTo(mid + Math.cos(angle) * (inner + amp), mid + Math.sin(angle) * (inner + amp))
        ctx.strokeStyle = armed ? 'rgba(255, 191, 71, 0.85)' : 'rgba(92, 225, 255, 0.8)'
        ctx.stroke()
      }

      if (armed && markRemainingMs !== undefined) {
        const ratio = Math.max(0, Math.min(1, markRemainingMs / 45000))
        ctx.beginPath()
        ctx.arc(mid, mid, mid * 0.86, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio)
        ctx.strokeStyle = '#ffbf47'
        ctx.lineWidth = 4
        ctx.stroke()
      }

      raf = window.requestAnimationFrame(draw)
    }
    raf = window.requestAnimationFrame(draw)
    return () => window.cancelAnimationFrame(raf)
  }, [phase, compact, markRemainingMs])

  return (
    <div
      className={`voice-orb ${phase} ${compact ? 'compact' : 'centerpiece'} ${active ? 'forefront' : 'settled'}`}
      title={keyphrase ? `Listening for ${keyphrase}` : 'Netty'}
    >
      <canvas ref={canvasRef} width={compact ? 92 : 220} height={compact ? 92 : 220} />
      {!compact && <span>{labelFor(phase, keyphrase, markLabel)}</span>}
      {compact && phase === 'armed' && <span className="orb-armed-label">MARK</span>}
    </div>
  )
}

function labelFor(phase: VoicePhase, keyphrase?: string, markLabel?: string | null): string {
  if (phase === 'armed') return `ON MY MARK — SAY MARK / GO${markLabel ? ` · ${markLabel}` : ''}`
  if (phase === 'speaking') return 'Speaking'
  if (phase === 'summoned' || phase === 'triggered') return 'Netty'
  if (phase === 'starting') return 'Starting mic'
  if (phase === 'error') return 'Mic error'
  if (phase === 'listening') return keyphrase ? `Listening · ${keyphrase}` : 'Listening'
  return 'Standby'
}
