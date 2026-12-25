import { WHISPER_PROMPT, whisperModelName, whisperTranscribeOptions } from '../shared/speech-engine'
import { resampleMono } from '../shared/vad'
import { applyWhisperWorkerLimits, whisperSessionOptions } from '../shared/whisper-runtime'

let threadPreset: 1 | 2 | 4 = 2
applyWhisperWorkerLimits(threadPreset)

type Transcriber = ((audio: Float32Array, options?: Record<string, unknown>) => Promise<{ text?: string } | Array<{ text?: string }>>) & {
  tokenizer?: { get_prompt_ids?: (text: string) => unknown }
  processor?: { get_prompt_ids?: (text: string) => unknown }
}

let transcriber: Transcriber | null = null
let loading: Promise<void> | null = null

interface WorkerRequest {
  id: number
  type: 'ensure' | 'transcribe' | 'shutdown'
  modelDir?: string
  samples?: Float32Array | number[]
  sampleRate?: number
  threads?: 1 | 2 | 4
}

function reply(message: unknown): void {
  process.parentPort?.postMessage(message)
}

async function ensure(modelDir: string): Promise<void> {
  if (transcriber) {
    reply({ type: 'status', status: { ready: true, downloading: false, progress: 100, message: 'Local Whisper ready.' } })
    return
  }
  if (!loading) {
    loading = load(modelDir)
  }
  await loading
}

async function load(modelDir: string): Promise<void> {
  reply({ type: 'status', status: { ready: false, downloading: true, progress: 0, message: 'Downloading Whisper model…' } })
  const transformers = await import('@huggingface/transformers')
  transformers.env.cacheDir = modelDir
  transformers.env.allowLocalModels = true
  transformers.env.allowRemoteModels = true
  if (transformers.env.backends?.onnx?.wasm) {
    transformers.env.backends.onnx.wasm.numThreads = threadPreset
  }
  const pipeline = await transformers.pipeline('automatic-speech-recognition', whisperModelName(), {
    session_options: whisperSessionOptions(threadPreset),
    progress_callback: (event: { status?: string; progress?: number; file?: string }) => {
      const progress = typeof event.progress === 'number' ? Math.max(0, Math.min(100, event.progress)) : 0
      reply({
        type: 'status',
        status: {
          ready: false,
          downloading: true,
          progress,
          message: event.file ? `Downloading ${event.file}` : 'Downloading Whisper model…'
        }
      })
    }
  })
  transcriber = pipeline as unknown as Transcriber
  reply({ type: 'status', status: { ready: true, downloading: false, progress: 100, message: 'Local Whisper ready.' } })
}

async function transcribe(samples: Float32Array, sampleRate: number): Promise<string> {
  if (!transcriber) throw new Error('Whisper model is not ready.')
  const audio = resampleMono(samples, sampleRate, 16000)
  const promptIds =
    transcriber.processor?.get_prompt_ids?.(WHISPER_PROMPT) ??
    transcriber.tokenizer?.get_prompt_ids?.(WHISPER_PROMPT)
  const output = await transcriber(audio, whisperTranscribeOptions(whisperModelName(), promptIds))
  const text = Array.isArray(output) ? output[0]?.text : output.text
  return (text ?? '').trim()
}

process.parentPort?.on('message', (event) => {
  const request = event.data as WorkerRequest
  void (async () => {
    try {
      if (request.type === 'shutdown') {
        process.exit(0)
      }
      if (request.type === 'ensure') {
        if (request.threads === 1 || request.threads === 2 || request.threads === 4) {
          if (threadPreset !== request.threads && transcriber) {
            transcriber = null
            loading = null
          }
          threadPreset = request.threads
          applyWhisperWorkerLimits(threadPreset)
        }
        await ensure(request.modelDir ?? '')
        reply({ id: request.id, type: 'ready' })
        return
      }
      if (request.type === 'transcribe') {
        const samples = request.samples instanceof Float32Array ? request.samples : Float32Array.from(request.samples ?? [])
        const text = await transcribe(samples, request.sampleRate ?? 16000)
        reply({ id: request.id, type: 'result', text })
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      reply({
        id: request.id,
        type: 'error',
        message,
        status: { ready: false, downloading: false, progress: 0, message: `Whisper failed: ${message}` }
      })
    }
  })()
})
