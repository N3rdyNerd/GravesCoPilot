import type { SpeechEngineId } from './types'

export const WHISPER_PROMPT =
  'Netty, Star Citizen, quantum, shields, countermeasures, landing gear, VTOL, decoupled, SCM, stealth, medpen, power to shields, power to weapons, power to engines, on my mark, mark, cancel, status report'

export function resolveSpeechEngine(requested: SpeechEngineId, whisperReady: boolean): SpeechEngineId {
  if (requested === 'whisper' && whisperReady) return 'whisper'
  return 'windows'
}

export function whisperModelName(): string {
  return 'Xenova/whisper-tiny.en'
}

export function isEnglishOnlyWhisperModel(modelId: string): boolean {
  return /\.en$/i.test(modelId.trim())
}

export function whisperTranscribeOptions(
  modelId: string,
  promptIds?: unknown
): Record<string, unknown> {
  const options: Record<string, unknown> = {}
  if (!isEnglishOnlyWhisperModel(modelId)) {
    options.language = 'english'
    options.task = 'transcribe'
  }
  if (promptIds) options.prompt_ids = promptIds
  return options
}

export function pcmFromIpc(samples: unknown): Float32Array {
  if (samples instanceof Float32Array) return samples
  if (samples instanceof ArrayBuffer) return new Float32Array(samples)
  if (ArrayBuffer.isView(samples)) {
    const view = samples as ArrayBufferView
    if (view instanceof Float32Array) return view
    return new Float32Array(view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength))
  }
  if (Array.isArray(samples)) return Float32Array.from(samples as number[])
  if (samples && typeof samples === 'object' && 'data' in samples && Array.isArray((samples as { data: unknown }).data)) {
    return Float32Array.from((samples as { data: number[] }).data)
  }
  throw new Error('Whisper audio payload was not a Float32Array.')
}
