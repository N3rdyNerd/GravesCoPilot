export function shouldSpeakTts(
  playedClip: boolean,
  config: { soundPackEnabled: boolean; ttsFallback: boolean }
): boolean {
  if (playedClip) return false
  if (!config.soundPackEnabled) return true
  return config.ttsFallback
}
