import type { VoicePhase } from '../../../shared/types'

export function VoiceOrb({
  phase,
  compact = false,
  keyphrase
}: {
  phase: VoicePhase
  compact?: boolean
  keyphrase?: string
}) {
  return (
    <div className={`voice-orb ${phase} ${compact ? 'compact' : ''}`} title={keyphrase ? `Listening for ${keyphrase}` : 'Co-pilot voice'}>
      <div className="orb-core" />
      <div className="orb-ring" />
      <div className="orb-wave" aria-hidden="true">
        {Array.from({ length: compact ? 5 : 9 }, (_, index) => (
          <i key={index} style={{ animationDelay: `${index * 70}ms` }} />
        ))}
      </div>
      {!compact && <span>{labelFor(phase, keyphrase)}</span>}
    </div>
  )
}

function labelFor(phase: VoicePhase, keyphrase?: string): string {
  if (phase === 'speaking') return 'Speaking'
  if (phase === 'triggered') return 'Command'
  if (phase === 'starting') return 'Starting mic'
  if (phase === 'error') return 'Mic error'
  if (phase === 'listening') return keyphrase ? `Listening · ${keyphrase}` : 'Listening'
  return 'Standby'
}
