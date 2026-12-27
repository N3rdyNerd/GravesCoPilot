import { EventEmitter } from 'node:events'
import { CalloutEngine } from '../shared/copilot/callouts'
import { operatorModeForLabel, parseCommand, resolveActionName, shouldTriggerToggle, speakQuery } from '../shared/copilot/commands'
import { ChatterEngine } from '../shared/chatter'
import { isMarkCancel, isMarkExecute, markExpired, type ArmedMark } from '../shared/on-my-mark'
import { QuantumEtaEngine } from '../shared/quantum-eta'
import { ReflexEngine } from '../shared/reflex'
import type { ParsedCommand } from '../shared/types'
import { balancePower, giveRemaining, halfPower, maxPower, setShare, type PowerAllocation, type PowerIntent } from '../shared/power'
import { emptyState, normalizeFrame } from '../shared/telemetry/normalize'
import { decideBridgeMode } from '../shared/bridge'
import { filterCallouts } from '../shared/copilot/callouts'
import { SimulatorEngine, type SimulatorControls } from '../shared/simulator/engine'
import type {
  AppConfig,
  CalloutEvent,
  ConnectionStatus,
  CopilotState,
  TriggerableAction
} from '../shared/types'
import { connectTelemetry, explainGrpcError, type TelemetryClientHandle } from './grpc-client'

export class TelemetryService extends EventEmitter {
  private config: AppConfig
  private client: TelemetryClientHandle | null = null
  private simulator = new SimulatorEngine()
  private simTimer: NodeJS.Timeout | null = null
  private reconnectTimer: NodeJS.Timeout | null = null
  private state: CopilotState = emptyState()
  private actions: TriggerableAction[] = []
  private frames = 0
  private fpsWindow = Date.now()
  private fps = 0
  private status: ConnectionStatus
  private callouts: CalloutEngine
  private lastContract: unknown = null
  private commandedAllocation: PowerAllocation = balancePower()
  private quantumEta = new QuantumEtaEngine()
  private chatter = new ChatterEngine()
  private armed: ArmedMark | null = null
  private armedCommand: ParsedCommand | null = null
  private markTimer: NodeJS.Timeout | null = null
  private greeted = false
  private reflex = new ReflexEngine()
  private lastModeLog = ''

  constructor(config: AppConfig) {
    super()
    this.config = config
    this.callouts = new CalloutEngine(config.thresholds, config.verbosity, config.callouts)
    this.status = this.makeStatus(config.simulator ? 'simulator' : 'disconnected', config.simulator ? 'Simulator Mode' : 'Not connected')
  }

  snapshot(): { state: CopilotState; status: ConnectionStatus; actions: TriggerableAction[] } {
    return { state: this.state, status: this.status, actions: this.actions }
  }

  applyConfig(config: AppConfig): void {
    const restart =
      config.simulator !== this.config.simulator ||
      config.host !== this.config.host ||
      config.port !== this.config.port ||
      config.passphrase !== this.config.passphrase
    this.config = config
    this.callouts.thresholds = config.thresholds
    this.callouts.verbosity = config.verbosity
    this.callouts.enabled = config.callouts
    this.chatter.setMuted(config.chatterMuted)
    if (restart) this.start()
  }

  markState(): { armed: boolean; label: string | null; remainingMs: number } {
    if (!this.armed) return { armed: false, label: null, remainingMs: 0 }
    return { armed: true, label: this.armed.label, remainingMs: Math.max(0, this.armed.timeoutMs - (Date.now() - this.armed.armedAt)) }
  }

  start(): void {
    this.stop()
    if (this.config.simulator) {
      this.startSimulator()
      return
    }
    this.connectLive()
  }

  stop(): void {
    if (this.simTimer) clearInterval(this.simTimer)
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer)
    this.clearMark()
    this.quantumEta.reset()
    this.simTimer = null
    this.reconnectTimer = null
    this.client?.close()
    this.client = null
  }

  setSimulatorControls(patch: Partial<SimulatorControls>): void {
    this.simulator.setControls(patch)
    this.emit('simulator', this.simulator.controls)
  }

  getSimulatorControls(): SimulatorControls {
    return this.simulator.controls
  }

  async switchOperatorMode(mode: SimulatorControls['operatorMode']): Promise<{ ok: boolean; message: string }> {
    if (this.config.simulator) {
      this.setSimulatorControls({ operatorMode: mode })
      return { ok: true, message: `Simulator operator mode ${mode}` }
    }
    if (this.state.operatorMode === mode) return { ok: true, message: 'Already in that state.' }
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const result = await this.trigger('v_operator_mode_cycle_forward')
      if (!result.ok) return result
      await wait(180)
      if (this.state.operatorMode === mode) return { ok: true, message: `Operator mode ${mode}` }
    }
    return { ok: false, message: `Could not reach operator mode ${mode}. Cycle it in the ship if the action is unavailable.` }
  }

  async applyPower(intent: PowerIntent): Promise<{ ok: boolean; message: string }> {
    const current = this.state.power?.allocation ?? this.commandedAllocation
    let next = current
    if (intent.kind === 'balance') next = balancePower()
    else if (intent.system && intent.kind === 'max') next = maxPower(intent.system)
    else if (intent.system && intent.kind === 'half') next = halfPower(intent.system)
    else if (intent.system && intent.kind === 'percent') next = setShare(current, intent.system, intent.percent ?? 50)
    else if (intent.system && intent.kind === 'remaining') next = giveRemaining(current, intent.system)
    return this.setAllocation(next, intent)
  }

  async setAllocation(next: PowerAllocation, intent?: PowerIntent): Promise<{ ok: boolean; message: string }> {
    this.commandedAllocation = next
    if (this.config.simulator) {
      this.simulator.setAllocation(next.weapons, next.shields, next.engines)
      return { ok: true, message: `Power ${next.weapons}/${next.shields}/${next.engines}` }
    }
    const action = resolvePowerAction(intent, this.actions)
    if (!action) {
      return {
        ok: true,
        message: 'Star Citizen 5.0 telemetry does not report power pips. Allocation is shown locally; no matching TriggerGameAction was listed.'
      }
    }
    return this.trigger(action)
  }

  async trigger(actionName: string): Promise<{ ok: boolean; message: string }> {
    if (this.config.simulator) {
      this.simulator.applyAction(actionName)
      return { ok: true, message: `Simulator applied ${actionName}` }
    }
    if (!this.client) return { ok: false, message: 'Not connected to Star Citizen telemetry.' }
    try {
      const result = await this.client.trigger(actionName)
      const ok = result.status === 'OK' || result.status === '1'
      return { ok, message: result.message || result.status }
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : 'Trigger failed' }
    }
  }

  async handleUtterance(text: string, source: 'speech' | 'typed' | 'ptt'): Promise<{ spoken?: string; message: string; soundEvent?: string }> {
    if (this.armed && markExpired(this.armed)) this.disarmMark('timeout')

    if (this.armed) {
      if (isMarkExecute(text) || isMarkExecute(text.replace(new RegExp(`^${this.config.keyphrase}\\s*`, 'i'), ''))) {
        const pending = this.armedCommand
        this.clearMark()
        this.emit('mark', { armed: false, transition: 'executed', label: pending?.label ?? null })
        this.emit('speak', { text: 'Mark.', soundEvent: 'mark_executed' })
        if (pending) await this.executeParsed(pending)
        return { spoken: 'Mark.', message: `On My Mark executed: ${pending?.label ?? 'action'}`, soundEvent: 'mark_executed' }
      }
      if (isMarkCancel(text) || isMarkCancel(text.replace(new RegExp(`^${this.config.keyphrase}\\s*`, 'i'), ''))) {
        this.disarmMark('canceled')
        return { spoken: 'Standing down.', message: 'On My Mark canceled.', soundEvent: 'mark_canceled' }
      }
    }

    const requireKeyphrase = source === 'speech' && this.config.triggerMode !== 'ptt' && !this.armed
    const effective = parseCommand(text, this.config.keyphrase, requireKeyphrase, {
      armed: Boolean(this.armed),
      learnedPhrases: this.config.learnedPhrases
    })

    if (!effective) return { message: 'Ignored: keyphrase not heard.' }
    if (effective.kind === 'unknown') {
      const spoken = effective.suggestion ? `Did you mean ${effective.suggestion}?` : 'Command not recognized.'
      this.emit('speak', { text: spoken, soundEvent: 'command_unknown' })
      return {
        spoken,
        message: effective.suggestion ? `Unknown command: ${effective.phrase}. Best guess: ${effective.suggestion}` : `Unknown command: ${effective.phrase}`,
        soundEvent: 'command_unknown'
      }
    }

    if (effective.kind === 'arm' && effective.armedCommand) {
      this.armMark(effective)
      return { spoken: 'On my mark.', message: `Armed: ${effective.label}. Say Mark or Go.`, soundEvent: 'mark_armed' }
    }

    if (effective.kind === 'companion') {
      if (effective.companion === 'quiet') {
        this.chatter.setMuted(true)
        this.config = { ...this.config, chatterMuted: true }
        this.emit('config-patch', { chatterMuted: true })
        this.emit('speak', { text: 'Going quiet.', soundEvent: 'quiet_mode' })
        return { spoken: 'Going quiet.', message: 'Chatter muted.', soundEvent: 'quiet_mode' }
      }
      if (effective.companion === 'chatter_resume') {
        this.chatter.setMuted(false)
        this.config = { ...this.config, chatterMuted: false }
        this.emit('config-patch', { chatterMuted: false })
        this.emit('speak', { text: 'I am here.', soundEvent: 'chatter_resume' })
        return { spoken: 'I am here.', message: 'Chatter resumed.', soundEvent: 'chatter_resume' }
      }
      this.emit('speak', { text: 'Yes?', soundEvent: 'wake_summon' })
      this.emit('voice-phase', 'summoned')
      return { spoken: 'Yes?', message: 'Netty summoned.', soundEvent: 'wake_summon' }
    }

    if (effective.bridgeMode) {
      this.config = { ...this.config, bridgeMode: effective.bridgeMode, autoSwitchMode: false }
      this.emit('config-patch', { bridgeMode: effective.bridgeMode, autoSwitchMode: false })
    }
    return this.executeParsed(effective)
  }

  private async executeParsed(effective: ParsedCommand): Promise<{ spoken?: string; message: string; soundEvent?: string }> {
    if (effective.bridgeMode && !effective.actionName) {
      const spoken = `${effective.label ?? 'Bridge'} ready.`
      this.emit('speak', { text: spoken, soundEvent: effective.soundEvent ?? 'ack_generic' })
      return { spoken, message: spoken, soundEvent: effective.soundEvent ?? 'ack_generic' }
    }

    if (effective.kind === 'query' && effective.query) {
      const spoken =
        effective.query === 'itinerary'
          ? nextStopSpeech(this.config.itinerary)
          : speakQuery(effective.query, this.state)
      const slot = effective.soundEvent ?? (effective.query === 'itinerary' ? 'itinerary_next' : 'status_report')
      this.emit('speak', { text: spoken, soundEvent: slot })
      return { spoken, message: spoken, soundEvent: slot }
    }

    if (effective.kind === 'action' && effective.actionName === 'power_allocate' && !effective.power) {
      const system = /shield/i.test(effective.label ?? '') ? 'shields' : /weapon/i.test(effective.label ?? '') ? 'weapons' : 'engines'
      const result = await this.applyPower({ kind: 'max', system })
      const slot = system === 'shields' ? 'power_shields' : system === 'weapons' ? 'power_weapons' : 'power_engines'
      this.emit('speak', { text: result.ok ? 'Acknowledged.' : result.message, soundEvent: slot })
      return { spoken: 'Acknowledged.', message: result.message, soundEvent: slot }
    }

    if (effective.kind === 'action' && effective.power) {
      const result = await this.applyPower(effective.power)
      const spoken = result.ok ? 'Acknowledged.' : result.message
      this.emit('speak', { text: spoken, soundEvent: effective.soundEvent ?? 'power_reset' })
      return { spoken, message: result.message, soundEvent: effective.soundEvent ?? 'power_reset' }
    }

    if (effective.kind === 'action' && effective.actionName) {
      const operator = operatorModeForLabel(effective.label)
      if (operator) {
        const result = await this.switchOperatorMode(operator)
        const spoken = result.ok ? 'Acknowledged.' : result.message
        this.emit('speak', { text: spoken, soundEvent: effective.soundEvent ?? 'ack_generic' })
        return { spoken, message: result.message, soundEvent: effective.soundEvent ?? 'ack_generic' }
      }
      const actionName = resolveActionName(effective.actionName, this.actions)
      if (!shouldTriggerToggle(actionName, effective.desired, this.state)) {
        const spoken = 'Already in that state.'
        this.emit('speak', { text: spoken, soundEvent: 'ack_generic' })
        return { spoken, message: spoken, soundEvent: 'ack_generic' }
      }
      const result = await this.trigger(actionName)
      const spoken = result.ok ? 'Acknowledged.' : result.message
      this.emit('speak', { text: spoken, soundEvent: effective.soundEvent ?? 'ack_generic' })
      return { spoken, message: result.message, soundEvent: effective.soundEvent ?? 'ack_generic' }
    }

    return { message: 'No action taken.' }
  }

  private async runReflex(now: number): Promise<void> {
    const fires = this.reflex.evaluate(this.state, this.config.reflex, now)
    for (const fire of fires) {
      this.emit('reflex', { id: fire.id, mode: this.config.reflex.mode, label: fire.label, phase: 'trigger' })
      this.emit('speak', { text: fire.callout, soundEvent: fire.soundEvent })
      if (this.config.reflex.mode === 'auto') {
        await this.executeParsed(fire.command)
        this.emit('reflex', { id: fire.id, mode: 'auto', label: fire.label, phase: 'executed' })
      } else if (this.config.reflex.mode === 'confirm') {
        this.armMark({ kind: 'arm', phrase: fire.label, label: fire.label, soundEvent: 'mark_armed', armedCommand: fire.command }, 5000)
        this.emit('reflex', { id: fire.id, mode: 'confirm', label: fire.label, phase: 'armed' })
      }
    }
  }

  private armMark(command: ParsedCommand, timeoutMs = Math.max(10, this.config.markTimeoutSec) * 1000): void {
    this.clearMark()
    this.armed = { phrase: command.phrase, label: command.label ?? command.phrase, armedAt: Date.now(), timeoutMs }
    this.armedCommand = command.armedCommand ?? null
    this.emit('mark', { armed: true, transition: 'armed', label: this.armed.label, timeoutMs })
    this.emit('speak', { text: 'On my mark. Say mark or go.', soundEvent: 'mark_armed' })
    this.emit('voice-phase', 'armed')
    this.markTimer = setTimeout(() => this.disarmMark('timeout'), timeoutMs)
  }

  private disarmMark(reason: 'canceled' | 'timeout'): void {
    const label = this.armed?.label ?? null
    this.clearMark()
    this.emit('mark', { armed: false, transition: reason, label })
    this.emit('speak', { text: reason === 'timeout' ? 'Mark window expired.' : 'Standing down.', soundEvent: 'mark_canceled' })
  }

  private clearMark(): void {
    if (this.markTimer) clearTimeout(this.markTimer)
    this.markTimer = null
    this.armed = null
    this.armedCommand = null
  }

  private startSimulator(): void {
    this.actions = this.simulator.listActions()
    this.setStatus('simulator', 'Simulator Mode', 'Star Citizen is not required. Drive the mock from the Simulator panel.')
    this.simTimer = setInterval(() => {
      const frame = this.simulator.tick(0.05)
      this.ingest(frame)
    }, 50)
    this.emit('actions', this.actions)
  }

  private connectLive(): void {
    this.setStatus('connecting', `Connecting to ${this.config.host}:${this.config.port}`, null)
    try {
      this.client = connectTelemetry(this.config.host, this.config.port, this.config.passphrase)
    } catch (error) {
      const explained = explainGrpcError(error)
      this.setStatus(explained.link, explained.message, explained.hint)
      this.scheduleReconnect()
      return
    }

    let sawFrame = false
    this.client.stream.on('data', (frame: unknown) => {
      sawFrame = true
      this.ingest(this.keepContract(frame))
    })
    this.client.stream.on('error', (error: unknown) => {
      const explained = explainGrpcError(error)
      this.setStatus(explained.link, explained.message, explained.hint)
      this.scheduleReconnect()
    })
    this.client.stream.on('end', () => {
      if (!sawFrame) {
        this.setStatus('quiet', 'Connected, but the game has not sent a frame yet.', 'Load into the universe. The main menu often sends nothing.')
      } else {
        this.setStatus('disconnected', 'Telemetry stream ended.', 'The game closed the stream. Reconnecting.')
      }
      this.scheduleReconnect()
    })

    this.client
      .listActions()
      .then((actions) => {
        this.actions = actions
        this.emit('actions', actions)
        if (!sawFrame) this.setStatus('quiet', 'Connected. Waiting for the first telemetry frame.', 'If you are in the menu, enter the universe.')
      })
      .catch((error) => {
        const explained = explainGrpcError(error)
        this.setStatus(explained.link, explained.message, explained.hint)
      })
  }

  private keepContract(frame: unknown): unknown {
    const rec = frame as { actor?: { state?: { trackedContract?: { details?: unknown; revision?: number } } } }
    const contract = rec?.actor?.state?.trackedContract
    if (contract?.details) this.lastContract = contract.details
    else if (contract && this.lastContract) contract.details = this.lastContract
    return frame
  }

  private ingest(frame: unknown): void {
    this.state = normalizeFrame(frame, this.state)
    if (this.state.power && !this.state.power.allocationLive) {
      this.state = {
        ...this.state,
        power: { ...this.state.power, allocation: this.commandedAllocation, allocationLive: false }
      }
    } else if (this.state.power?.allocationLive) {
      this.commandedAllocation = this.state.power.allocation
    }
    this.frames += 1
    const now = Date.now()
    if (now - this.fpsWindow >= 1000) {
      this.fps = this.frames
      this.frames = 0
      this.fpsWindow = now
    }
    this.status = {
      ...this.status,
      framesPerSecond: this.fps,
      lastFrameAt: now,
      link: this.config.simulator ? 'simulator' : 'connected',
      message: this.config.simulator ? 'Simulator Mode' : 'Streaming telemetry'
    }
    this.emit('state', this.state)
    this.emit('status', this.status)
    this.logModeDecision()

    if (this.config.calloutsEnabled) {
      const events = filterCallouts(
        [...this.callouts.evaluate(this.state, now), ...this.quantumEta.evaluate(this.state)],
        this.config.callouts
      )
      for (const event of events) {
        this.chatter.noteAlert(now)
        this.emit('callout', event)
      }
    }

    const chatter = this.chatter.evaluate(this.state, this.config.chatter, { armed: Boolean(this.armed), now })
    if (chatter && this.config.calloutsEnabled && this.config.verbosity !== 'muted' && this.config.callouts.chatter) this.emit('callout', chatter)

    void this.runReflex(now)

    if (!this.greeted) {
      this.greeted = true
      this.emit('speak', { text: 'O.R.B.I.T. CoPilot online.', soundEvent: 'startup_greeting' })
    }
  }

  private logModeDecision(): void {
    const decision = decideBridgeMode(this.state, {
      autoSwitch: this.config.autoSwitchMode,
      pinnedMode: this.config.bridgeMode,
      combatPinned: !this.config.autoSwitchMode && this.config.bridgeMode === 'scm-combat',
      fpsPinned: !this.config.autoSwitchMode && this.config.bridgeMode === 'fps-combat'
    })
    if (decision.logLine === this.lastModeLog) return
    this.lastModeLog = decision.logLine
    this.emit('mode-decision', decision)
  }

  private scheduleReconnect(): void {
    if (this.config.simulator) return
    if (this.reconnectTimer) return
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null
      this.start()
    }, 2500)
  }

  private setStatus(link: ConnectionStatus['link'], message: string, hint: string | null): void {
    this.status = this.makeStatus(link, message, hint)
    this.emit('status', this.status)
  }

  private makeStatus(link: ConnectionStatus['link'], message: string, hint: string | null = null): ConnectionStatus {
    return {
      link,
      host: this.config.host,
      port: this.config.port,
      message,
      hint,
      framesPerSecond: this.fps,
      lastFrameAt: this.status?.lastFrameAt ?? null,
      simulator: this.config.simulator
    }
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function nextStopSpeech(itinerary: { stops: Array<{ name: string; done: boolean }>; activeIndex: number }): string {
  const stop = itinerary.stops[itinerary.activeIndex]
  return stop ? `Next stop: ${stop.name}.` : 'No itinerary stop is active.'
}

function resolvePowerAction(intent: PowerIntent | undefined, actions: TriggerableAction[]): string | null {
  if (!intent) return null
  const names = actions.map((action) => action.actionName)
  const pick = (pattern: RegExp) => names.find((name) => pattern.test(name)) ?? null
  if (intent.kind === 'balance') return pick(/power.*(reset|balance|equal)/i)
  if (intent.system === 'shields' && intent.kind === 'max') return pick(/power.*(shield).*(max|all|full)|shield.*power/i)
  if (intent.system === 'engines' && intent.kind === 'max') return pick(/power.*(engine|thrust).*(max|all|full)/i)
  if (intent.system === 'weapons' && intent.kind === 'max') return pick(/power.*(weapon).*(max|all|full)/i)
  return pick(/power.*(pip|alloc|preset|focus)/i)
}

export type { CalloutEvent }
