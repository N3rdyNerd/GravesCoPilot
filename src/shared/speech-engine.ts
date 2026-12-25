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
