export type SpeechListenerState = 'starting' | 'listening' | 'error' | 'stopped'

export type SpeechEvent =
  | { type: 'ready'; recognizer: string; phrases: number }
  | { type: 'heard'; text: string; confidence: number; grammar: 'commands' | 'dictation' }
  | { type: 'rejected'; text: string; confidence: number }
  | { type: 'error'; message: string }

export function parseSpeechLine(line: string): SpeechEvent | null {
  const trimmed = line.trim()
  if (!trimmed) return null
  try {
    const parsed = JSON.parse(trimmed) as Partial<SpeechEvent> & { type?: string }
    if (parsed.type === 'ready' && typeof parsed.recognizer === 'string') {
      return { type: 'ready', recognizer: parsed.recognizer, phrases: Number(parsed.phrases) || 0 }
    }
    if (parsed.type === 'heard' && typeof parsed.text === 'string') {
      return {
        type: 'heard',
        text: parsed.text,
        confidence: Number(parsed.confidence) || 0,
        grammar: parsed.grammar === 'dictation' ? 'dictation' : 'commands'
      }
    }
    if (parsed.type === 'rejected' && typeof parsed.text === 'string') {
      return { type: 'rejected', text: parsed.text, confidence: Number(parsed.confidence) || 0 }
    }
    if (parsed.type === 'error' && typeof parsed.message === 'string') {
      return { type: 'error', message: parsed.message }
    }
    return null
  } catch {
    return { type: 'heard', text: trimmed, confidence: 1, grammar: 'commands' }
  }
}
