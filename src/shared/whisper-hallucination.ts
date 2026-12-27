const HALLUCINATIONS = new Set([
  'you',
  'thank you',
  'thanks',
  'thanks for watching',
  'thank you for watching',
  'youre welcome',
  "you're welcome",
  'bye',
  'goodbye',
  'oh',
  'yes',
  'no',
  'okay',
  'ok',
  'uh',
  'um',
  'hmm',
  'watch',
  'the',
  'a'
])

export function normalizeTranscript(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function isWhisperHallucination(text: string, clip: { peak: number; seconds: number }): boolean {
  const spoken = normalizeTranscript(text)
  if (!spoken) return true
  const shortOrQuiet = clip.seconds <= 2.4 || clip.peak <= 0.08
  if (!shortOrQuiet) return false
  if (HALLUCINATIONS.has(spoken)) return true
  const words = spoken.split(' ')
  return words.length <= 2 && words.every((word) => HALLUCINATIONS.has(word) || word.length <= 2)
}

export function shouldSkipQuietClip(level: { peak: number; rms: number }): boolean {
  return level.peak < 0.045 || level.rms < 0.008
}
