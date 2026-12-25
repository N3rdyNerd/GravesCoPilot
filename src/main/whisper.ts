import { join } from 'node:path'
import { app, utilityProcess, type UtilityProcess } from 'electron'
import type { WhisperStatus } from '../shared/whisper-runtime'

export type { WhisperStatus }

interface Pending {
  resolve: (value: string | void) => void
  reject: (error: Error) => void
}

export class WhisperEngine {
  status: WhisperStatus = { ready: false, downloading: false, progress: 0, message: 'Whisper model not loaded.' }
  private child: UtilityProcess | null = null
  private nextId = 1
  private readonly pending = new Map<number, Pending>()
  private onProgress: ((status: WhisperStatus) => void) | null = null

  modelDir(): string {
    return join(app.getPath('userData'), 'models')
  }

  private threads: 1 | 2 | 4 = 2

  setThreads(threads: 1 | 2 | 4): void {
    if (this.threads === threads) return
    this.threads = threads
    this.status = { ...this.status, ready: false, message: 'Whisper thread preset changed.' }
  }

  async ensure(onProgress?: (status: WhisperStatus) => void): Promise<WhisperStatus> {
    this.onProgress = onProgress ?? this.onProgress
    if (this.status.ready) return this.status
    await this.request('ensure')
    return this.status
  }

  async transcribe(samples: Float32Array, sampleRate: number): Promise<string> {
    if (!this.status.ready) throw new Error('Whisper model is not ready.')
    const text = await this.request('transcribe', { samples, sampleRate })
    return typeof text === 'string' ? text : ''
  }

  stop(): void {
    this.child?.postMessage({ type: 'shutdown' })
    this.child?.kill()
    this.child = null
    for (const pending of this.pending.values()) pending.reject(new Error('Whisper worker stopped.'))
    this.pending.clear()
  }

  private start(): UtilityProcess {
    if (this.child) return this.child
    const child = utilityProcess.fork(join(__dirname, 'whisper-worker.js'), [], {
      serviceName: 'orbit-whisper',
      stdio: 'pipe'
    })
    child.on('message', (message: { id?: number; type: string; text?: string; message?: string; status?: WhisperStatus }) => {
      if (message.status) {
        this.status = message.status
        this.onProgress?.(this.status)
      }
      if (typeof message.id !== 'number') return
      const pending = this.pending.get(message.id)
      if (!pending) return
      this.pending.delete(message.id)
      if (message.type === 'error') pending.reject(new Error(message.message ?? 'Whisper worker error'))
      else pending.resolve(message.text)
    })
    child.on('exit', () => {
      this.child = null
      this.status = { ...this.status, ready: false, downloading: false, message: 'Whisper worker stopped.' }
      for (const pending of this.pending.values()) pending.reject(new Error('Whisper worker stopped.'))
      this.pending.clear()
    })
    this.child = child
    return child
  }

  private request(type: 'ensure' | 'transcribe', payload: { samples?: Float32Array; sampleRate?: number } = {}): Promise<string | void> {
    const child = this.start()
    const id = this.nextId
    this.nextId += 1
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      child.postMessage({ id, type, modelDir: this.modelDir(), threads: this.threads, ...payload })
    })
  }
}
