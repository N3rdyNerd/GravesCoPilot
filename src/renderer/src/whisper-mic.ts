export class WhisperMic {
  private stream: MediaStream | null = null
  private context: AudioContext | null = null
  private processor: ScriptProcessorNode | null = null
  private chunks: Float32Array[] = []
  private speaking = false
  private silentMs = 0
  private voicedMs = 0
  private running = false

  async start(onUtterance: (samples: Float32Array, sampleRate: number) => void): Promise<void> {
    if (this.running) return
    this.running = true
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } })
    this.context = new AudioContext()
    const source = this.context.createMediaStreamSource(this.stream)
    this.processor = this.context.createScriptProcessor(4096, 1, 1)
    const sampleRate = this.context.sampleRate
    this.processor.onaudioprocess = (event) => {
      if (!this.running) return
      const input = event.inputBuffer.getChannelData(0)
      const copy = new Float32Array(input)
      const rms = Math.sqrt(copy.reduce((sum, sample) => sum + sample * sample, 0) / copy.length)
      const frameMs = (copy.length / sampleRate) * 1000
      if (rms >= 0.02) {
        this.voicedMs += frameMs
        this.silentMs = 0
        this.chunks.push(copy)
        if (this.voicedMs >= 180) this.speaking = true
      } else if (this.speaking) {
        this.silentMs += frameMs
        this.chunks.push(copy)
        if (this.silentMs >= 700) {
          const samples = flatten(this.chunks)
          this.resetUtterance()
          if (samples.length > sampleRate * 0.25) onUtterance(samples, sampleRate)
        }
      } else {
        this.voicedMs = 0
      }
    }
    source.connect(this.processor)
    this.processor.connect(this.context.destination)
  }

  stop(): void {
    this.running = false
    this.processor?.disconnect()
    this.stream?.getTracks().forEach((track) => track.stop())
    void this.context?.close()
    this.processor = null
    this.stream = null
    this.context = null
    this.resetUtterance()
  }

  private resetUtterance(): void {
    this.chunks = []
    this.speaking = false
    this.silentMs = 0
    this.voicedMs = 0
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
