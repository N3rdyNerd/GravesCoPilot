import type { ReactNode } from 'react'
import { BRIDGE_SLOTS, bridgeModeById, type BridgeModeId, type BridgeSlot } from '../../../shared/bridge'
import type { VoicePhase } from '../../../shared/types'
import { VoiceOrb } from '../components/VoiceOrb'
import { reflexModeLabel } from '../../../shared/reflex'
import type { ReflexMode } from '../../../shared/types'

export function CuratedBridge({
  mode,
  voicePhase,
  keyphrase,
  markArmed,
  markLabel,
  markRemainingMs,
  reflexMode,
  renderPanel
}: {
  mode: BridgeModeId
  voicePhase: VoicePhase
  keyphrase: string
  markArmed: boolean
  markLabel: string | null
  markRemainingMs: number
  reflexMode: ReflexMode
  renderPanel: (panelId: string, title: string) => ReactNode
}) {
  const bridge = bridgeModeById(mode)
  return (
    <div className={`curated-bridge bridge-${mode}`} data-mode={mode}>
      {BRIDGE_SLOTS.map((slot) => (
        <BridgeWedge key={`${mode}-${slot}`} slot={slot} title={bridge.slots[slot].title}>
          {renderPanel(bridge.slots[slot].id, bridge.slots[slot].title)}
        </BridgeWedge>
      ))}
      <div className="bridge-hub">
        <VoiceOrb
          phase={markArmed ? 'armed' : voicePhase}
          keyphrase={keyphrase}
          forefront={markArmed || voicePhase === 'speaking' || voicePhase === 'summoned' || voicePhase === 'triggered'}
          markLabel={markLabel}
          markRemainingMs={markRemainingMs}
        />
        <b>{bridge.label}</b>
        <span className={`reflex-pill reflex-${reflexMode}`}>{reflexModeLabel(reflexMode)}</span>
      </div>
    </div>
  )
}

function BridgeWedge({ slot, title, children }: { slot: BridgeSlot; title: string; children: ReactNode }) {
  return (
    <section className={`bridge-wedge slot-${slot}`}>
      <header>{title}</header>
      <div className="bridge-wedge-body">{children}</div>
    </section>
  )
}
