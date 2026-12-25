import { EventEmitter } from 'node:events'
import { CalloutEngine } from '../shared/copilot/callouts'
import { operatorModeForLabel, parseCommand, resolveActionName, shouldTriggerToggle, speakQuery } from '../shared/copilot/commands'
import { emptyState, normalizeFrame } from '../shared/telemetry/normalize'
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

  constructor(config: AppConfig) {
    super()
    this.config = config
    this.callouts = new CalloutEngine(config.thresholds, config.verbosity)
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
    if (restart) this.start()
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

  async handleUtterance(text: string, source: 'speech' | 'typed' | 'ptt'): Promise<{ spoken?: string; message: string }> {
    const requireKeyphrase = source === 'speech' && this.config.triggerMode !== 'ptt'
    const effective = parseCommand(text, this.config.keyphrase, requireKeyphrase)

    if (!effective) return { message: 'Ignored: keyphrase not heard.' }
    if (effective.kind === 'unknown') return { spoken: 'Command not recognized.', message: `Unknown command: ${effective.phrase}` }

    if (effective.kind === 'query' && effective.query) {
      const spoken = speakQuery(effective.query, this.state)
      this.emit('speak', spoken)
      return { spoken, message: spoken }
    }

    if (effective.kind === 'action' && effective.actionName) {
      const operator = operatorModeForLabel(effective.label)
      if (operator) {
        const result = await this.switchOperatorMode(operator)
        const spoken = result.ok ? 'Acknowledged.' : result.message
        this.emit('speak', spoken)
        return { spoken, message: result.message }
      }
      const actionName = resolveActionName(effective.actionName, this.actions)
      if (!shouldTriggerToggle(actionName, effective.desired, this.state)) {
        const spoken = 'Already in that state.'
        this.emit('speak', spoken)
        return { spoken, message: spoken }
      }
      const result = await this.trigger(actionName)
      const spoken = result.ok ? 'Acknowledged.' : result.message
      this.emit('speak', spoken)
      return { spoken, message: result.message }
    }

    return { message: 'No action taken.' }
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

    if (this.config.calloutsEnabled) {
      const events = this.callouts.evaluate(this.state, now)
      for (const event of events) this.emit('callout', event)
    }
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

export type { CalloutEvent }
