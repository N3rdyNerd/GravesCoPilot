export const DEFAULT_VAD_THRESHOLD = 0.006

export interface VadDecision {
  speaking: boolean
  ended: boolean
  rms: number
  peak: number
}

export class SpeechVad {
  private speaking = false
  private voicedMs = 0
  private silentMs = 0
  private noiseFloor = 0.002

  constructor(
    public threshold = DEFAULT_VAD_THRESHOLD,
    private readonly startMs = 160,
    private readonly endMs = 700
  ) {}

  reset(): void {
    this.speaking = false
    this.voicedMs = 0
    this.silentMs = 0
  }

  effectiveThreshold(): number {
    return Math.max(this.threshold, Math.min(this.threshold * 1.4, this.noiseFloor * 1.8))
  }

  push(samples: Float32Array, sampleRate: number): VadDecision {
    const { rms, peak } = measure(samples)
    const frameMs = (samples.length / sampleRate) * 1000
    const gate = this.effectiveThreshold()
    if (rms >= gate) {
      this.voicedMs += frameMs
      this.silentMs = 0
      if (this.voicedMs >= this.startMs) this.speaking = true
      return { speaking: this.speaking, ended: false, rms, peak }
    }
    this.noiseFloor = this.noiseFloor * 0.95 + rms * 0.05
    if (!this.speaking) {
      this.voicedMs = 0
      return { speaking: false, ended: false, rms, peak }
    }
    this.silentMs += frameMs
    if (this.silentMs >= this.endMs) {
      this.reset()
      return { speaking: false, ended: true, rms, peak }
    }
    return { speaking: true, ended: false, rms, peak }
  }
}

export function measure(samples: Float32Array): { rms: number; peak: number } {
  let sum = 0
  let peak = 0
  for (const sample of samples) {
    const abs = Math.abs(sample)
    if (abs > peak) peak = abs
    sum += sample * sample
  }
  return { rms: samples.length ? Math.sqrt(sum / samples.length) : 0, peak }
}

export function resampleMono(input: Float32Array, fromRate: number, toRate = 16000): Float32Array {
  if (fromRate === toRate) return input
  const ratio = fromRate / toRate
  const length = Math.max(1, Math.round(input.length / ratio))
  const output = new Float32Array(length)
  for (let i = 0; i < length; i += 1) {
    const src = i * ratio
    const left = Math.floor(src)
    const right = Math.min(input.length - 1, left + 1)
    const mix = src - left
    output[i] = input[left] * (1 - mix) + input[right] * mix
  }
  return output
}

export function formatWhisperCapture(seconds: number, peak: number): string {
  return `whisper captured ${seconds.toFixed(1)}s audio (peak ${peak.toFixed(2)})`
}

export function formatWhisperError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  return `whisper error: ${message}`
}

export function formatWhisperEmpty(): string {
  return 'rejected "" · whisper returned no transcript'
}
