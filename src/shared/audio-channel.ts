export type VoicePriority = 'interrupt' | 'drop'

export interface VoiceWorkSignal {
  cancelled: () => boolean
  setStop: (stop: () => void) => void
}

export class VoiceChannel {
  private playing = false
  private token = 0
  private stopCurrent: (() => void) | null = null

  isPlaying(): boolean {
    return this.playing
  }

  interrupt(): void {
    this.token += 1
    const stop = this.stopCurrent
    this.stopCurrent = null
    this.playing = false
    stop?.()
  }

  async run(priority: VoicePriority, work: (signal: VoiceWorkSignal) => Promise<void>): Promise<'played' | 'dropped'> {
    if (this.playing && priority === 'drop') return 'dropped'
    if (this.playing) this.interrupt()
    const token = ++this.token
    this.playing = true
    try {
      await work({
        cancelled: () => token !== this.token,
        setStop: (stop) => {
          if (token === this.token) this.stopCurrent = stop
        }
      })
      return token === this.token ? 'played' : 'dropped'
    } finally {
      if (token === this.token) {
        this.playing = false
        this.stopCurrent = null
      }
    }
  }
}

export function voicePriorityFor(slot: string | undefined, critical = false): VoicePriority {
  if (critical) return 'interrupt'
  if (slot?.startsWith('chatter_')) return 'drop'
  return 'interrupt'
}
