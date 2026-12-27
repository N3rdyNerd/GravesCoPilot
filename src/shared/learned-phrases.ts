import { normalizeSpeech } from './copilot/commands'
import type { LearnedPhrase } from './types'

export function learnedCommandFor(
  utterance: string,
  keyphrase: string,
  learned: LearnedPhrase[]
): string | null {
  const spoken = normalizeSpeech(utterance)
  const wake = normalizeSpeech(keyphrase)
  const rest = spoken.startsWith(`${wake} `) ? spoken.slice(wake.length).trim() : spoken
  for (const entry of learned) {
    const heard = normalizeSpeech(entry.heard)
    if (!heard) continue
    if (spoken === heard || rest === heard || spoken === `${wake} ${heard}`) return entry.command
  }
  return null
}

export function extractMicPhrase(message: string): string | null {
  const match = message.match(/^(?:heard|rejected) "([^"]+)"/)
  return match?.[1] ?? null
}
