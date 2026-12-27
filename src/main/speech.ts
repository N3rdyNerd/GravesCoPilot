import { spawn, spawnSync, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { grammarPhrases } from '../shared/copilot/commands'
import { parseSpeechLine, type SpeechEvent, type SpeechListenerState } from '../shared/speech-events'
import { SpeechSessionGuard, speechConfigKey } from '../shared/speech-session'
import { wakeAliases } from '../shared/wake-aliases'

export interface SpeechStatus {
  state: SpeechListenerState
  message: string
}

export class SpeechListener {
  private child: ChildProcessWithoutNullStreams | null = null
  private readonly guard = new SpeechSessionGuard()
  private onHeard: ((text: string) => void) | null = null
  private onEvent: ((event: SpeechEvent) => void) | null = null
  private onStatus: ((status: SpeechStatus) => void) | null = null
  status: SpeechStatus = { state: 'stopped', message: 'Mic listener stopped.' }

  start(
    keyphrase: string,
    onHeard: (text: string) => void,
    onEvent?: (event: SpeechEvent) => void,
    onStatus?: (status: SpeechStatus) => void,
    armed = false,
    force = false
  ): SpeechStatus {
    const key = speechConfigKey(keyphrase, armed)
    const healthy = Boolean(this.child && !this.child.killed && this.status.state !== 'stopped' && this.status.state !== 'error')
    if (!force && this.guard.shouldReuse(key, healthy)) {
      this.onHeard = onHeard
      this.onEvent = onEvent ?? null
      this.onStatus = onStatus ?? null
      return this.status
    }

    this.stop()
    this.onHeard = onHeard
    this.onEvent = onEvent ?? null
    this.onStatus = onStatus ?? null
    if (process.platform !== 'win32') {
      this.setStatus('error', 'Windows speech recognition runs on Windows. Use the Command Test Bar on this machine.')
      return this.status
    }

    const sessionId = this.guard.begin(key)
    this.setStatus('starting', 'Starting Windows speech recognition.')
    const script = speechScriptPath()
    const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script], {
      stdio: ['pipe', 'pipe', 'pipe']
    })
    this.child = child
    child.stdout.setEncoding('utf8')
    child.stderr.setEncoding('utf8')
    let buffer = ''
    child.stdout.on('data', (chunk: string) => {
      if (!this.guard.isCurrent(sessionId)) return
      buffer += chunk
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''
      for (const line of lines) this.handleLine(line, sessionId)
    })
    child.stderr.on('data', (chunk: string) => {
      if (!this.guard.isCurrent(sessionId)) return
      const message = chunk.trim()
      if (!message) return
      this.onEvent?.({ type: 'error', message })
      this.setStatus('error', message)
    })
    child.on('error', (error) => {
      if (!this.guard.isCurrent(sessionId)) return
      this.setStatus('error', error.message)
      this.onEvent?.({ type: 'error', message: error.message })
    })
    child.on('exit', (code) => {
      if (!this.guard.isCurrent(sessionId)) return
      if (this.status.state === 'stopped') return
      const message = `Windows speech recognizer exited (${code ?? 'unknown'}).`
      this.setStatus('error', message)
      this.onEvent?.({ type: 'error', message })
      if (this.child === child) this.child = null
    })
    child.stdin.write(
      `${JSON.stringify({
        phrases: grammarPhrases(keyphrase, armed),
        keyphrase,
        armed,
        wakeAliases: wakeAliases(keyphrase)
      })}\n`
    )
    return this.status
  }

  stop(): void {
    const child = this.child
    this.child = null
    this.guard.clear()
    if (child) killRecognizerProcess(child)
    this.setStatus('stopped', 'Mic listener stopped.')
  }

  private handleLine(line: string, sessionId: number): void {
    if (!this.guard.isCurrent(sessionId)) return
    const event = parseSpeechLine(line)
    if (!event) return
    this.onEvent?.(event)
    if (event.type === 'ready') {
      this.setStatus('listening', `Listening with ${event.recognizer} (${event.phrases} phrases).`)
    }
    if (event.type === 'heard') this.onHeard?.(event.text)
    if (event.type === 'error') this.setStatus('error', event.message)
  }

  private setStatus(state: SpeechListenerState, message: string): void {
    this.status = { state, message }
    this.onStatus?.(this.status)
  }
}

export function killRecognizerProcess(child: ChildProcessWithoutNullStreams): void {
  const pid = child.pid
  try {
    child.stdin.end()
  } catch {
    // The pipe may already be closed if the recognizer crashed.
  }
  if (process.platform === 'win32' && pid) {
    spawnSync('taskkill', ['/F', '/T', '/PID', String(pid)], { stdio: 'ignore' })
  }
  try {
    child.kill()
  } catch {
    // taskkill already tore the process tree down.
  }
}

function speechScriptPath(): string {
  const packaged = join(process.resourcesPath ?? '', 'speech', 'windows-recognizer.ps1')
  if (existsSync(packaged)) return packaged
  return join(__dirname, '../../src/speech/windows-recognizer.ps1')
}
