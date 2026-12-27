import { normalizeSpeech } from './copilot/commands'

export const MARK_EXECUTE = ['mark', 'go', 'execute', 'do it', 'now']
export const MARK_CANCEL = ['cancel', 'stand down', 'belay that', 'abort']

export interface ArmedMark {
  phrase: string
  label: string
  armedAt: number
  timeoutMs: number
}

export function stripOnMyMark(text: string): { armed: boolean; rest: string } {
  const spoken = normalizeSpeech(text)
  const match = spoken.match(/^(.*)\s+on my mark$/)
  if (!match) return { armed: false, rest: spoken }
  return { armed: true, rest: match[1].trim() }
}

export function isMarkExecute(text: string): boolean {
  const spoken = normalizeSpeech(text)
  return MARK_EXECUTE.includes(spoken)
}

export function isMarkCancel(text: string): boolean {
  const spoken = normalizeSpeech(text)
  return MARK_CANCEL.includes(spoken)
}

export function markExpired(armed: ArmedMark, now = Date.now()): boolean {
  return now - armed.armedAt >= armed.timeoutMs
}

export function markRemainingMs(armed: ArmedMark, now = Date.now()): number {
  return Math.max(0, armed.timeoutMs - (now - armed.armedAt))
}
