import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { grammarPhrases } from '../shared/copilot/commands'
import { parseSpeechLine, type SpeechEvent, type SpeechListenerState } from '../shared/speech-events'

export interface SpeechStatus {
  state: SpeechListenerState
  message: string
}

export class SpeechListener {
  private child: ChildProcessWithoutNullStreams | null = null
  private onHeard: ((text: string) => void) | null = null
  private onEvent: ((event: SpeechEvent) => void) | null = null
  private onStatus: ((status: SpeechStatus) => void) | null = null
  status: SpeechStatus = { state: 'stopped', message: 'Mic listener stopped.' }

  start(
    keyphrase: string,
    onHeard: (text: string) => void,
    onEvent?: (event: SpeechEvent) => void,
    onStatus?: (status: SpeechStatus) => void,
    armed = false
  ): SpeechStatus {
    this.stop()
    this.onHeard = onHeard
    this.onEvent = onEvent ?? null
    this.onStatus = onStatus ?? null
    if (process.platform !== 'win32') {
      this.setStatus('error', 'Windows speech recognition runs on Windows. Use the Command Test Bar on this machine.')
      return this.status
    }

    this.setStatus('starting', 'Starting Windows speech recognition.')
    const script = speechScriptPath()
    this.child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script], {
      stdio: ['pipe', 'pipe', 'pipe']
    })
    this.child.stdout.setEncoding('utf8')
    this.child.stderr.setEncoding('utf8')
    let buffer = ''
    this.child.stdout.on('data', (chunk: string) => {
      buffer += chunk
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''
      for (const line of lines) this.handleLine(line)
    })
    this.child.stderr.on('data', (chunk: string) => {
      const message = chunk.trim()
      if (!message) return
      this.onEvent?.({ type: 'error', message })
      this.setStatus('error', message)
    })
    this.child.on('error', (error) => {
      this.setStatus('error', error.message)
      this.onEvent?.({ type: 'error', message: error.message })
    })
    this.child.on('exit', (code) => {
      if (this.status.state === 'stopped') return
      const message = `Windows speech recognizer exited (${code ?? 'unknown'}).`
      this.setStatus('error', message)
      this.onEvent?.({ type: 'error', message })
      this.child = null
    })
    this.child.stdin.write(`${JSON.stringify({ phrases: grammarPhrases(keyphrase, armed), keyphrase, armed })}\n`)
    return this.status
  }

  stop(): void {
    if (!this.child) {
      this.setStatus('stopped', 'Mic listener stopped.')
      return
    }
    const child = this.child
    this.child = null
    child.kill()
    this.setStatus('stopped', 'Mic listener stopped.')
  }

  private handleLine(line: string): void {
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

function speechScriptPath(): string {
  const packaged = join(process.resourcesPath ?? '', 'speech', 'windows-recognizer.ps1')
  if (existsSync(packaged)) return packaged
  return join(__dirname, '../../src/speech/windows-recognizer.ps1')
}
