import { DEFAULT_VAD_THRESHOLD, SpeechVad, measure } from '../../shared/vad'

export interface WhisperMicOptions {
  deviceId?: string
  threshold?: number
  onLevel?: (rms: number, peak: number) => void
}

export class WhisperMic {
  private stream: MediaStream | null = null
  private context: AudioContext | null = null
  private source: MediaStreamAudioSourceNode | null = null
  private processor: ScriptProcessorNode | null = null
  private mute: GainNode | null = null
  private chunks: Float32Array[] = []
  private preroll: Float32Array[] = []
  private peak = 0
  private vad = new SpeechVad()
  private running = false
  private options: WhisperMicOptions = {}
  private onUtterance: ((samples: Float32Array, sampleRate: number, peak: number) => void) | null = null
  private probe: { chunks: Float32Array[]; until: number; resolve: (result: { samples: Float32Array; sampleRate: number; peak: number }) => void } | null = null

  get active(): boolean {
    return this.running
  }

  activeTrackLabel(): string {
    const track = this.stream?.getAudioTracks()[0]
    return track?.label || 'System Default'
  }

  async start(
    onUtterance: (samples: Float32Array, sampleRate: number, peak: number) => void,
    options: WhisperMicOptions = {}
  ): Promise<void> {
    this.onUtterance = onUtterance
    this.options = options
    this.vad.threshold = options.threshold ?? DEFAULT_VAD_THRESHOLD
    if (this.running) return
    this.running = true
    try {
      const audio: MediaTrackConstraints = {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
      if (options.deviceId) audio.deviceId = { exact: options.deviceId }
      this.stream = await navigator.mediaDevices.getUserMedia({ audio })
      this.context = new AudioContext()
      if (this.context.state === 'suspended') await this.context.resume()
      this.source = this.context.createMediaStreamSource(this.stream)
      this.processor = this.context.createScriptProcessor(4096, 1, 1)
      this.mute = this.context.createGain()
      this.mute.gain.value = 0
      const sampleRate = this.context.sampleRate
      this.processor.onaudioprocess = (event) => {
        if (!this.running || !this.context) return
        if (this.context.state === 'suspended') void this.context.resume()
        const copy = new Float32Array(event.inputBuffer.getChannelData(0))
        const level = measure(copy)
        this.options.onLevel?.(level.rms, level.peak)
        if (this.probe) {
          this.probe.chunks.push(copy)
          this.peak = Math.max(this.peak, level.peak)
          if (Date.now() >= this.probe.until) this.finishProbe(sampleRate)
          return
        }
        const decision = this.vad.push(copy, sampleRate)
        this.preroll.push(copy)
        if (this.preroll.length > 8) this.preroll.shift()
        if (decision.speaking && this.chunks.length === 0) this.chunks.push(...this.preroll)
        else if (decision.speaking || decision.ended) this.chunks.push(copy)
        if (decision.speaking || decision.ended) this.peak = Math.max(this.peak, decision.peak)
        if (decision.ended) {
          const samples = flatten(this.chunks)
          const peak = this.peak
          this.resetUtterance()
          if (samples.length > sampleRate * 0.25) this.onUtterance?.(samples, sampleRate, peak)
        }
      }
      this.source.connect(this.processor)
      this.processor.connect(this.mute)
      this.mute.connect(this.context.destination)
    } catch (error) {
      this.running = false
      this.stop()
      throw error
    }
  }

  async captureSeconds(seconds: number): Promise<{ samples: Float32Array; sampleRate: number; peak: number }> {
    if (!this.running || !this.context) throw new Error('Microphone is not listening.')
    return new Promise((resolve) => {
      this.probe = { chunks: [], until: Date.now() + seconds * 1000, resolve }
      this.peak = 0
    })
  }

  stop(): void {
    this.running = false
    this.processor?.disconnect()
    this.mute?.disconnect()
    this.source?.disconnect()
    this.stream?.getTracks().forEach((track) => track.stop())
    void this.context?.close()
    this.processor = null
    this.mute = null
    this.source = null
    this.stream = null
    this.context = null
    this.probe = null
    this.resetUtterance()
    this.vad.reset()
  }

  private finishProbe(sampleRate: number): void {
    if (!this.probe) return
    const probe = this.probe
    this.probe = null
    probe.resolve({ samples: flatten(probe.chunks), sampleRate, peak: this.peak })
    this.peak = 0
  }

  private resetUtterance(): void {
    this.chunks = []
    this.preroll = []
    this.peak = 0
  }
}

function flatten(chunks: Float32Array[]): Float32Array {
  const length = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const output = new Float32Array(length)
  let offset = 0
  for (const chunk of chunks) {
    output.set(chunk, offset)
    offset += chunk.length
  }
  return output
}
