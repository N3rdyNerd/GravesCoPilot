import type { ReactNode } from 'react'
import { BRIDGE_SLOTS, bridgeModeById, type BridgeModeId, type BridgeSlot } from '../../../shared/bridge'
import type { VoicePhase } from '../../../shared/types'
import { VoiceOrb } from '../components/VoiceOrb'
import { reflexModeLabel } from '../../../shared/reflex'
import type { ReflexMode } from '../../../shared/types'

const BEZEL: Record<BridgeSlot, string> = {
  topLeft: '0,0 100,0 92,100 0,86',
  topCenter: '6,0 94,0 100,100 0,100',
  topRight: '0,0 100,0 100,86 8,100',
  bottom: '5,0 95,0 100,100 0,100',
  left1: '0,0 100,0 94,100 0,100',
  left2: '0,0 78,0 100,100 0,100',
  left3: '0,0 78,0 100,100 0,100',
  left4: '0,0 100,0 94,100 0,100',
  right1: '0,0 100,0 100,100 6,100',
  right2: '22,0 100,0 100,100 0,100',
  right3: '22,0 100,0 100,100 0,100',
  right4: '0,0 100,0 100,100 6,100'
}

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
        <i className="bridge-hub-ring" />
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
      <svg className="bridge-bezel" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <polygon points={BEZEL[slot]} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="bridge-wedge-face">
        <header>{title}</header>
        <div className="bridge-wedge-body">{children}</div>
      </div>
    </section>
  )
}
