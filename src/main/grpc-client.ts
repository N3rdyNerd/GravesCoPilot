import { accessSync } from 'node:fs'
import { join } from 'node:path'
import * as grpc from '@grpc/grpc-js'
import * as protoLoader from '@grpc/proto-loader'
import type { TriggerableAction } from '../shared/types'

export interface TelemetryClientHandle {
  stream: grpc.ClientReadableStream<unknown>
  listActions: () => Promise<TriggerableAction[]>
  trigger: (actionName: string, holdMs?: number) => Promise<{ status: string; message: string }>
  close: () => void
}

function protoRoot(): string {
  const packaged = join(process.resourcesPath ?? '', 'proto')
  const local = join(appRoot(), 'proto')
  return packagedIfPresent(packaged) ? packaged : local
}

function appRoot(): string {
  return join(__dirname, '../..')
}

function packagedIfPresent(dir: string): boolean {
  try {
    accessSync(join(dir, 'sc/game/telemetry/v1/api.proto'))
    return true
  } catch {
    return false
  }
}

function loadService(): grpc.ServiceClientConstructor {
  const root = protoRoot()
  const definition = protoLoader.loadSync(join(root, 'sc/game/telemetry/v1/api.proto'), {
    keepCase: false,
    longs: Number,
    enums: String,
    defaults: false,
    oneofs: true,
    includeDirs: [root]
  })
  const loaded = grpc.loadPackageDefinition(definition) as unknown as {
    sc: { game: { telemetry: { v1: { GameTelemetryService: grpc.ServiceClientConstructor } } } }
  }
  return loaded.sc.game.telemetry.v1.GameTelemetryService
}

function metadata(passphrase: string): grpc.Metadata {
  const meta = new grpc.Metadata()
  meta.set('authorization', `Bearer ${passphrase}`)
  return meta
}

function statusName(value: unknown): string {
  if (typeof value === 'string') return value.replace('TRIGGER_GAME_ACTION_STATUS_', '')
  return String(value ?? 'UNKNOWN')
}

export function connectTelemetry(host: string, port: number, passphrase: string): TelemetryClientHandle {
  const Service = loadService()
  const client = new Service(`${host}:${port}`, grpc.credentials.createInsecure(), {
    'grpc.max_receive_message_length': 1024 * 1024
  })
  const meta = metadata(passphrase)
  const stream = client.TelemetryStream({}, meta) as grpc.ClientReadableStream<unknown>

  const listActions = (): Promise<TriggerableAction[]> =>
    new Promise((resolve, reject) => {
      client.ListTriggerableActions({}, meta, (error: grpc.ServiceError | null, response: { actions?: Array<Record<string, unknown>> }) => {
        if (error) {
          reject(error)
          return
        }
        resolve(
          (response.actions ?? []).map((action) => ({
            actionName: String(action.actionName ?? action.action_name ?? ''),
            category: String(action.category ?? ''),
            holdable: Boolean(action.holdable)
          }))
        )
      })
    })

  const trigger = (actionName: string, holdMs?: number): Promise<{ status: string; message: string }> =>
    new Promise((resolve, reject) => {
      const request: Record<string, unknown> = { actionName }
      if (holdMs && holdMs > 0) request.holdMs = holdMs
      client.TriggerGameAction(request, meta, (error: grpc.ServiceError | null, response: { status?: unknown; message?: string }) => {
        if (error) {
          reject(error)
          return
        }
        resolve({ status: statusName(response.status), message: response.message ?? '' })
      })
    })

  return {
    stream,
    listActions,
    trigger,
    close: () => {
      stream.cancel()
      client.close()
    }
  }
}

export function explainGrpcError(error: unknown): { link: 'unauthenticated' | 'unavailable' | 'error'; message: string; hint: string } {
  const err = error as grpc.ServiceError
  const code = err?.code
  if (code === grpc.status.UNAUTHENTICATED) {
    return {
      link: 'unauthenticated',
      message: 'The game rejected the telemetry passphrase.',
      hint: 'Copy Game Telemetry Passphrase from Options → Comms, FOIP, VR & Head Tracking and paste it in Settings.'
    }
  }
  if (code === grpc.status.UNAVAILABLE) {
    return {
      link: 'unavailable',
      message: 'Nothing accepted a telemetry connection.',
      hint: 'Start Star Citizen, load into the universe, and turn on Game Telemetry under COMMS/FOIP. Or switch Simulator Mode on.'
    }
  }
  if (code === grpc.status.RESOURCE_EXHAUSTED) {
    return {
      link: 'error',
      message: 'The game is rate-limiting passphrase attempts.',
      hint: 'Wait a second, confirm the passphrase, then reconnect.'
    }
  }
  return {
    link: 'error',
    message: err?.message || 'Telemetry connection failed.',
    hint: 'Confirm Star Citizen is running with Game Telemetry enabled, then reconnect.'
  }
}
