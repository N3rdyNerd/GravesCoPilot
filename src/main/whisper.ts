import { join } from 'node:path'
import { app } from 'electron'
import { WHISPER_PROMPT, whisperModelName } from '../shared/speech-engine'

export interface WhisperStatus {
  ready: boolean
  downloading: boolean
  progress: number
  message: string
}

type Transcriber = ((audio: Float32Array, options?: Record<string, unknown>) => Promise<{ text?: string } | Array<{ text?: string }>>) & {
  tokenizer?: { get_prompt_ids?: (text: string) => unknown }
  processor?: { get_prompt_ids?: (text: string) => unknown }
}

export class WhisperEngine {
  private transcriber: Transcriber | null = null
  private loading: Promise<void> | null = null
  status: WhisperStatus = { ready: false, downloading: false, progress: 0, message: 'Whisper model not loaded.' }

  modelDir(): string {
    return join(app.getPath('userData'), 'models')
  }

  async ensure(onProgress?: (status: WhisperStatus) => void): Promise<WhisperStatus> {
    if (this.transcriber) return this.status
    if (this.loading) {
      await this.loading
      return this.status
    }
    this.loading = this.load(onProgress)
    try {
      await this.loading
    } finally {
      this.loading = null
    }
    return this.status
  }

  async transcribe(samples: Float32Array, sampleRate: number): Promise<string> {
    if (!this.transcriber) throw new Error('Whisper model is not ready.')
    const audio = sampleRate === 16000 ? samples : resample(samples, sampleRate, 16000)
    const promptIds =
      this.transcriber.processor?.get_prompt_ids?.(WHISPER_PROMPT) ??
      this.transcriber.tokenizer?.get_prompt_ids?.(WHISPER_PROMPT)
    const output = await this.transcriber(audio, {
      language: 'english',
      task: 'transcribe',
      ...(promptIds ? { prompt_ids: promptIds } : {})
    })
    const text = Array.isArray(output) ? output[0]?.text : output.text
    return (text ?? '').trim()
  }

  private async load(onProgress?: (status: WhisperStatus) => void): Promise<void> {
    this.status = { ready: false, downloading: true, progress: 0, message: 'Downloading Whisper model…' }
    onProgress?.(this.status)
    const transformers = await import('@huggingface/transformers')
    transformers.env.cacheDir = this.modelDir()
    transformers.env.allowLocalModels = true
    const transcriber = await transformers.pipeline('automatic-speech-recognition', whisperModelName(), {
      progress_callback: (event: { status?: string; progress?: number; file?: string }) => {
        const progress = typeof event.progress === 'number' ? Math.max(0, Math.min(100, event.progress)) : this.status.progress
        this.status = {
          ready: false,
          downloading: true,
          progress,
          message: event.file ? `Downloading ${event.file}` : 'Downloading Whisper model…'
        }
        onProgress?.(this.status)
      }
    })
    this.transcriber = transcriber as unknown as Transcriber
    this.status = { ready: true, downloading: false, progress: 100, message: 'Local Whisper ready.' }
    onProgress?.(this.status)
  }
}

function resample(input: Float32Array, fromRate: number, toRate: number): Float32Array {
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
