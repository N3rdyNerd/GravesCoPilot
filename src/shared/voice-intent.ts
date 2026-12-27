import { parseCommand } from './copilot/commands'
import type { AppConfig } from './types'

export function utteranceRequiresWake(
  source: 'speech' | 'typed' | 'ptt',
  config: Pick<AppConfig, 'triggerMode' | 'listenMode' | 'commandWithoutWake'>
): boolean {
  if (source === 'typed' || source === 'ptt') return false
  if (config.triggerMode === 'ptt' || config.listenMode === 'ptt') return false
  if (config.commandWithoutWake) return false
  return true
}

export function ignoredWakeHint(text: string, keyphrase: string): string | null {
  const parsed = parseCommand(text, keyphrase, false)
  if (!parsed || parsed.kind === 'unknown' || parsed.kind === 'companion') return null
  const label = (parsed.label ?? parsed.phrase ?? text).replace(/^Landing gear /i, 'gear ').toLowerCase()
  const heard = /gear/.test(text.toLowerCase()) ? text.replace(/[.!?]+$/g, '').trim() : label
  return `Heard a command ("${heard}") but no wake word. Start with "${keyphrase}" or hold PTT.`
}

export function highConfidenceCommand(text: string, keyphrase: string): boolean {
  const parsed = parseCommand(text, keyphrase, false)
  return Boolean(parsed && parsed.kind !== 'unknown' && parsed.kind !== 'companion')
}
