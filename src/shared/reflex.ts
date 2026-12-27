import type { CopilotState, ParsedCommand, ReflexSettings } from './types'
import { ShieldAlertGate } from './shield-guard'

export const DEFAULT_REFLEX: ReflexSettings = {
  mode: 'off',
  missileLock: { enabled: true, cooldownSec: 6 },
  shieldsLow: { enabled: true, cooldownSec: 15, threshold: 0.3 },
  quantumInterdict: { enabled: true, cooldownSec: 20 },
  hullCritical: { enabled: true, cooldownSec: 20, threshold: 0.25 },
  healthCritical: { enabled: false, cooldownSec: 20, threshold: 0.35 }
}

export interface ReflexFire {
  id: keyof Omit<ReflexSettings, 'mode'>
  label: string
  callout: string
  soundEvent: string
  command: ParsedCommand
}

export class ReflexEngine {
  private readonly lastFired = new Map<string, number>()
  private wasTraveling = false
  private lastEta: number | null = null
  private readonly shieldGate = new ShieldAlertGate()

  evaluate(state: CopilotState, settings: ReflexSettings, now = Date.now()): ReflexFire[] {
    if (settings.mode === 'off') {
      this.rememberQuantum(state)
      return []
    }
    const fires: ReflexFire[] = []
    const missile = state.annunciators.some((light) => light.id === 'misl' && (light.severity === 'warning' || light.severity === 'caution'))
    if (settings.missileLock.enabled && missile && this.ready('missileLock', settings.missileLock.cooldownSec, now)) {
      fires.push({
        id: 'missileLock',
        label: 'Deploy countermeasures',
        callout: 'Missile lock. Deploying countermeasures.',
        soundEvent: 'countermeasures',
        command: { kind: 'action', phrase: 'countermeasures', actionName: 'v_weapon_countermeasure_burst', desired: 'toggle', label: 'Countermeasures', soundEvent: 'countermeasures' }
      })
    }

    const shields = state.shields?.level
    const shieldTrip = settings.shieldsLow.threshold ?? 0.3
    const shieldsLive = this.shieldGate.allow(state, now)
    if (shieldsLive && settings.shieldsLow.enabled && shields !== null && shields !== undefined && shields < shieldTrip && this.ready('shieldsLow', settings.shieldsLow.cooldownSec, now)) {
      fires.push({
        id: 'shieldsLow',
        label: 'Max power to shields',
        callout: 'Shields low. Diverting power to shields.',
        soundEvent: 'power_shields',
        command: { kind: 'action', phrase: 'power to shields', actionName: 'power_allocate', label: 'Power to shields', soundEvent: 'power_shields', power: { kind: 'max', system: 'shields' } }
      })
    }

    const traveling = state.quantum?.state === 'TRAVELING'
    const eta = state.quantum?.etaSeconds ?? null
    const interdicted = this.wasTraveling && !traveling && state.quantum?.state !== 'COOLDOWN' && (this.lastEta === null || this.lastEta > 12)
    if (settings.quantumInterdict.enabled && interdicted && this.ready('quantumInterdict', settings.quantumInterdict.cooldownSec, now)) {
      fires.push({
        id: 'quantumInterdict',
        label: 'Combat mode',
        callout: 'Quantum interdiction. Switching to combat mode.',
        soundEvent: 'mode_combat',
        command: { kind: 'action', phrase: 'combat mode', actionName: 'v_master_mode_set_scm', desired: 'on', label: 'Master mode SCM', soundEvent: 'mode_combat' }
      })
    }

    const hull = state.vehicle?.hull
    const hullTrip = settings.hullCritical.threshold ?? 0.25
    if (shieldsLive && settings.hullCritical.enabled && hull !== null && hull !== undefined && hull < hullTrip && this.ready('hullCritical', settings.hullCritical.cooldownSec, now)) {
      fires.push({
        id: 'hullCritical',
        label: 'Hull critical, max shields',
        callout: 'Hull critical. Diverting power to shields.',
        soundEvent: 'hull_critical',
        command: { kind: 'action', phrase: 'power to shields', actionName: 'power_allocate', label: 'Power to shields', soundEvent: 'power_shields', power: { kind: 'max', system: 'shields' } }
      })
    }

    const health = state.vitals?.health.ratio
    const healthTrip = settings.healthCritical.threshold ?? 0.35
    const onFoot = state.context === 'on-foot' || state.locomotion === 'ON_FOOT' || state.vitals?.locomotion === 'ON_FOOT'
    if (settings.healthCritical.enabled && onFoot && health !== null && health !== undefined && health < healthTrip && this.ready('healthCritical', settings.healthCritical.cooldownSec, now)) {
      fires.push({
        id: 'healthCritical',
        label: 'Use medpen',
        callout: 'Health critical. Using medpen.',
        soundEvent: 'helmet_medpen',
        command: { kind: 'action', phrase: 'medpen', actionName: 'v_medpen', desired: 'toggle', label: 'MedPen', soundEvent: 'helmet_medpen' }
      })
    }

    this.rememberQuantum(state)
    if (traveling && eta !== null) this.lastEta = eta
    return fires
  }

  private ready(id: string, cooldownSec: number, now: number): boolean {
    const last = this.lastFired.get(id) ?? Number.NEGATIVE_INFINITY
    if (now - last < cooldownSec * 1000) return false
    this.lastFired.set(id, now)
    return true
  }

  private rememberQuantum(state: CopilotState): void {
    const traveling = state.quantum?.state === 'TRAVELING'
    if (traveling && state.quantum?.etaSeconds !== null && state.quantum?.etaSeconds !== undefined) {
      this.lastEta = state.quantum.etaSeconds
    }
    this.wasTraveling = Boolean(traveling)
  }
}

export function reflexModeLabel(mode: ReflexSettings['mode']): string {
  if (mode === 'auto') return 'REFLEX: AUTO'
  if (mode === 'confirm') return 'REFLEX: CONFIRM'
  return 'REFLEX: OFF'
}
