import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { grammarPhrases } from '../shared/copilot/commands'

export class SpeechListener {
  private child: ChildProcessWithoutNullStreams | null = null
  private onHeard: ((text: string) => void) | null = null

  start(keyphrase: string, onHeard: (text: string) => void): { ok: boolean; message: string } {
    this.stop()
    this.onHeard = onHeard
    if (process.platform !== 'win32') {
      return {
        ok: false,
        message: 'Windows speech recognition runs on Windows. Use the Command Test Bar on this machine.'
      }
    }

    const script = speechScriptPath()
    this.child = spawn(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script],
      { stdio: ['pipe', 'pipe', 'pipe'] }
    )
    this.child.stdout.setEncoding('utf8')
    let buffer = ''
    this.child.stdout.on('data', (chunk: string) => {
      buffer += chunk
      const lines = buffer.split(/\r?\n/)
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        const text = line.trim()
        if (text) this.onHeard?.(text)
      }
    })
    this.child.stdin.write(`${JSON.stringify({ phrases: grammarPhrases(keyphrase) })}\n`)
    return { ok: true, message: 'Listening with Windows speech recognition.' }
  }

  stop(): void {
    if (!this.child) return
    this.child.kill()
    this.child = null
  }
}

function speechScriptPath(): string {
  const packaged = join(process.resourcesPath ?? '', 'speech', 'windows-recognizer.ps1')
  if (existsSync(packaged)) return packaged
  return join(__dirname, '../../src/speech/windows-recognizer.ps1')
}
