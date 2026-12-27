import type { CalloutEvent, CalloutFlags, CalloutThresholds, CopilotState, Verbosity } from '../types'
import { DEFAULT_CALLOUTS, DEFAULT_THRESHOLDS } from '../types'
import { faceLabel } from '../telemetry/normalize'
import { ShieldAlertGate } from '../shield-guard'

interface Armed {
  lastSpokenAt: number
  latched: boolean
  inactiveSince: number | null
}

export function calloutCategory(id: string): keyof CalloutFlags | null {
  if (id === 'g-high' || id.startsWith('g-')) return 'gLoad'
  if (id.startsWith('shield-') || id.startsWith('face-down-')) return 'shields'
  if (id.startsWith('h-')) return 'hydrogen'
  if (id.startsWith('q-')) return 'quantumFuel'
  if (id.startsWith('qt-')) return 'quantum'
  if (id === 'o2' || id.startsWith('o2')) return 'oxygen'
  if (id === 'rad' || id.startsWith('rad')) return 'radiation'
  if (id.startsWith('temp-')) return 'temperature'
  if (id.startsWith('health-') || id === 'hydration') return 'health'
  if (id.startsWith('contract-')) return 'contract'
  if (id.startsWith('chatter-')) return 'chatter'
  if (id.startsWith('hull-')) return 'hull'
  if (id.startsWith('cs-')) return 'crimeStat'
  if (id.startsWith('loco-')) return 'locomotion'
  if (id === 'missile-lock') return 'missile'
  return null
}

export function filterCallouts(events: CalloutEvent[], flags: CalloutFlags = DEFAULT_CALLOUTS): CalloutEvent[] {
  return events.filter((event) => {
    const category = calloutCategory(event.id)
    return !category || flags[category] !== false
  })
}

export class CalloutEngine {
  private readonly armed = new Map<string, Armed>()
  private previous: CopilotState | null = null
  private gHighSince: number | null = null
  private readonly shieldGate = new ShieldAlertGate()
  thresholds: CalloutThresholds
  verbosity: Verbosity
  enabled: CalloutFlags

  constructor(thresholds: CalloutThresholds = DEFAULT_THRESHOLDS, verbosity: Verbosity = 'full', enabled: CalloutFlags = DEFAULT_CALLOUTS) {
    this.thresholds = thresholds
    this.verbosity = verbosity
    this.enabled = enabled
  }

  reset(): void {
    this.armed.clear()
    this.previous = null
    this.gHighSince = null
  }

  evaluate(state: CopilotState, now = Date.now()): CalloutEvent[] {
    if (this.verbosity === 'muted') {
      this.previous = state
      return []
    }

    const events: CalloutEvent[] = []
    const t = this.thresholds
    const prev = this.previous

    const shield = state.shields?.level
    const shieldsLive = this.shieldGate.allow(state, now)
    if (shieldsLive && shield !== null && shield !== undefined) {
      this.thresholdDown(events, 'shield-50', shield, t.shieldWarn, 0.08, now, false, 'Shields at fifty percent.')
      this.thresholdDown(events, 'shield-25', shield, t.shieldCritical, 0.08, now, true, 'Shields critical.')
      this.edge(events, 'shield-down', shield <= 0.01, now, true, 'Shields down.')
      const restored = prev?.shields?.level !== undefined && prev.shields.level !== null && prev.shields.level <= 0.01 && shield > 0.15
      this.pulse(events, 'shield-restored', restored, now, false, 'Shields restored.')
    }

    if (shieldsLive) {
      state.shields?.faces.forEach((face, index) => {
        const name = faceLabel(index, state.shields?.faces.length ?? 0)
        this.edge(events, `face-down-${index}`, face <= 0.01, now, true, `${name} shield face down.`)
      })
    }

    const hydrogen = state.fuel?.hydrogen
    if (hydrogen !== null && hydrogen !== undefined) {
      this.thresholdDown(events, 'h-25', hydrogen, t.hydrogenWarn, 0.05, now, false, 'Hydrogen at twenty-five percent.')
      this.thresholdDown(events, 'h-10', hydrogen, t.hydrogenCritical, 0.04, now, true, 'Hydrogen critical.')
    }

    const quantumFuel = state.fuel?.quantum
    if (quantumFuel !== null && quantumFuel !== undefined) {
      this.thresholdDown(events, 'q-25', quantumFuel, t.quantumWarn, 0.05, now, false, 'Quantum fuel at twenty-five percent.')
      this.thresholdDown(events, 'q-10', quantumFuel, t.quantumCritical, 0.04, now, true, 'Quantum fuel critical.')
    }

    const qt = state.quantum
    if (qt) {
      const traveling = qt.state === 'TRAVELING'
      const spooled = (qt.spoolRatio ?? 0) >= 0.99 && (qt.state === 'ALIGNING' || qt.state === 'IDLE' || traveling)
      this.edge(events, 'qt-spooled', Boolean(spooled && (qt.calibrationRatio ?? 0) >= 0.99), now, false, 'Quantum drive spooled.', 700)
      this.edge(events, 'qt-jump', traveling, now, false, 'Quantum jump started.', 700)
    }

    const g = state.flight?.gCurrent ?? state.vitals?.gravity
    if (g !== null && g !== undefined) {
      this.sustainedG(events, Math.abs(g), now)
    }

    const oxygen = state.vitals?.oxygen.ratio
    if (oxygen !== null && oxygen !== undefined) {
      this.thresholdDown(events, 'o2', oxygen, t.oxygenWarn, 0.1, now, true, 'Oxygen low.')
    }

    const radiation = state.vitals?.radiation
    if (radiation !== null && radiation !== undefined) {
      this.thresholdUp(events, 'rad', radiation, t.radiationWarn, 0.08, now, true, 'Radiation warning.')
    }

    const crime = state.vitals?.crimeStat
    const prevCrime = prev?.vitals?.crimeStat
    if (crime !== null && crime !== undefined && prevCrime !== null && prevCrime !== undefined) {
      if (crime > prevCrime) {
        this.speak(events, 'cs-up', now, crime >= 3, `CrimeStat increased to ${crime}.`)
      } else if (prevCrime > 0 && crime === 0) {
        this.speak(events, 'cs-clear', now, false, 'CrimeStat cleared.')
      }
    }

    const body = state.vitals?.bodyTemp.current
    if (body !== null && body !== undefined) {
      this.thresholdDown(events, 'temp-low', body, t.tempLow, 1.5, now, true, 'Body temperature low.')
      this.thresholdUp(events, 'temp-high', body, t.tempHigh, 1.5, now, true, 'Body temperature high.')
    }

    const hull = state.vehicle?.hull
    if (hull !== null && hull !== undefined) {
      this.thresholdDown(events, 'hull-critical', hull, 0.25, 0.08, now, true, 'Hull critical.')
    }

    const health = state.vitals?.health.ratio
    if (health !== null && health !== undefined) {
      this.thresholdDown(events, 'health-low', health, 0.4, 0.08, now, false, 'Health low.')
      this.thresholdDown(events, 'health-critical', health, 0.2, 0.08, now, true, 'Health critical.')
    }

    const thirst = state.vitals?.thirst.ratio
    if (thirst !== null && thirst !== undefined) {
      this.thresholdDown(events, 'hydration', thirst, 0.25, 0.08, now, false, 'Hydration low.')
    }

    const locomotion = state.vitals?.locomotion
    const prevLoco = prev?.vitals?.locomotion
    if (locomotion && prevLoco && locomotion !== prevLoco) {
      if (locomotion === 'ON_FOOT' || locomotion === 'ONFOOT') this.pulse(events, 'loco-foot', true, now, false, 'On foot.')
      if (locomotion === 'EVA') this.pulse(events, 'loco-eva', true, now, false, 'EVA.')
      if (locomotion === 'SEATED') this.pulse(events, 'loco-seat', true, now, false, 'Seated.')
    }

    const locked = state.annunciators.some((light) => light.id === 'misl' && (light.severity === 'warning' || light.severity === 'caution'))
    this.edge(events, 'missile-lock', locked, now, true, 'Missile lock.')

    const revision = state.contract?.revision
    const prevRevision = prev?.contract?.revision
    if (revision !== null && revision !== undefined && prevRevision !== null && prevRevision !== undefined && revision !== prevRevision) {
      this.pulse(events, 'contract-update', true, now, false, 'Contract updated.')
    }

    this.previous = state
    const filtered = filterCallouts(events, this.enabled)
    if (this.verbosity === 'critical') return filtered.filter((event) => event.critical)
    return filtered
  }

  private slot(id: string): Armed {
    const existing = this.armed.get(id)
    if (existing) return existing
    const created = { lastSpokenAt: Number.NEGATIVE_INFINITY, latched: false, inactiveSince: null }
    this.armed.set(id, created)
    return created
  }

  private speak(events: CalloutEvent[], id: string, now: number, critical: boolean, text: string, cooldownMs = this.thresholds.cooldownMs): void {
    const slot = this.slot(id)
    if (now - slot.lastSpokenAt < cooldownMs) return
    slot.lastSpokenAt = now
    events.push({ id, text, critical })
  }

  private sustainedG(events: CalloutEvent[], value: number, now: number): void {
    const trip = this.thresholds.gWarn
    const sustain = this.thresholds.gSustainMs ?? 1500
    const cooldown = this.thresholds.gCooldownMs ?? 45000
    const slot = this.slot('g-high')
    if (value >= trip) {
      if (this.gHighSince === null) this.gHighSince = now
      if (!slot.latched && now - this.gHighSince >= sustain) {
        slot.latched = true
        this.speak(events, 'g-high', now, true, 'High G load.', cooldown)
      }
    } else if (value <= trip - 0.8) {
      this.gHighSince = null
      slot.latched = false
    }
  }

  private thresholdDown(
    events: CalloutEvent[],
    id: string,
    value: number,
    trip: number,
    hysteresis: number,
    now: number,
    critical: boolean,
    text: string
  ): void {
    const slot = this.slot(id)
    if (!slot.latched && value <= trip) {
      slot.latched = true
      this.speak(events, id, now, critical, text)
    } else if (slot.latched && value >= trip + hysteresis) {
      slot.latched = false
    }
  }

  private thresholdUp(
    events: CalloutEvent[],
    id: string,
    value: number,
    trip: number,
    hysteresis: number,
    now: number,
    critical: boolean,
    text: string
  ): void {
    const slot = this.slot(id)
    if (!slot.latched && value >= trip) {
      slot.latched = true
      this.speak(events, id, now, critical, text)
    } else if (slot.latched && value <= trip - hysteresis) {
      slot.latched = false
    }
  }

  private edge(
    events: CalloutEvent[],
    id: string,
    active: boolean,
    now: number,
    critical: boolean,
    text: string,
    holdMs = 0
  ): void {
    const slot = this.slot(id)
    if (active) {
      slot.inactiveSince = null
      if (!slot.latched) {
        slot.latched = true
        this.speak(events, id, now, critical, text)
      }
      return
    }
    if (!slot.latched) return
    if (holdMs <= 0) {
      slot.latched = false
      slot.inactiveSince = null
      return
    }
    if (slot.inactiveSince === null) slot.inactiveSince = now
    if (now - slot.inactiveSince >= holdMs) {
      slot.latched = false
      slot.inactiveSince = null
    }
  }

  private pulse(
    events: CalloutEvent[],
    id: string,
    fire: boolean,
    now: number,
    critical: boolean,
    text: string
  ): void {
    if (fire) this.speak(events, id, now, critical, text)
  }
}
