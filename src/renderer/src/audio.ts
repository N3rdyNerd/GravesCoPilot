import type { AppConfig } from '../../shared/types'
import { eventForCallout, pickClip, type SoundEvent } from '../../shared/soundpack'
import { nettySlotFor, nettySlotForCallout } from '../../shared/netty-slots'

let context: AudioContext | null = null
let analyser: AnalyserNode | null = null
let voiceLevel = 0
const lastClip = new Map<string, string>()

function audio(): AudioContext {
  context ??= new AudioContext()
  return context
}

function ensureAnalyser(): AnalyserNode {
  const ctx = audio()
  if (!analyser) {
    analyser = ctx.createAnalyser()
    analyser.fftSize = 256
    analyser.connect(ctx.destination)
  }
  return analyser
}

export function getVoiceLevel(): number {
  if (!analyser) return voiceLevel
  const data = new Uint8Array(analyser.frequencyBinCount)
  analyser.getByteTimeDomainData(data)
  let sum = 0
  for (const sample of data) {
    const centered = (sample - 128) / 128
    sum += centered * centered
  }
  voiceLevel = Math.min(1, Math.sqrt(sum / data.length) * 3.2)
  return voiceLevel
}

export async function playChirp(kind: 'open' | 'close', volume: number): Promise<void> {
  const ctx = audio()
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = 'square'
  osc.frequency.value = kind === 'open' ? 880 : 620
  gain.gain.value = Math.max(0.02, volume * 0.08)
  osc.connect(gain)
  gain.connect(ensureAnalyser())
  osc.start()
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.08)
  osc.stop(ctx.currentTime + 0.09)
  await new Promise((resolve) => window.setTimeout(resolve, 90))
}

export async function playClip(bytes: ArrayBuffer | Uint8Array, config: AppConfig): Promise<void> {
  const ctx = audio()
  const copy = bytes instanceof Uint8Array ? bytes.slice().buffer : bytes.slice(0)
  const buffer = await ctx.decodeAudioData(copy as ArrayBuffer)
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const gain = ctx.createGain()
  gain.gain.value = config.ttsVolume
  if (config.commsFilter) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 1400
    filter.Q.value = 0.9
    source.connect(filter)
    filter.connect(gain)
  } else {
    source.connect(gain)
  }
  gain.connect(ensureAnalyser())
  source.start()
  await new Promise((resolve) => {
    source.onended = () => resolve(undefined)
  })
}

export async function playEvent(
  event: string,
  config: AppConfig,
  matches: Record<string, string[]>
): Promise<{ played: boolean; clip: string | null }> {
  if (config.voiceAttackEnabled && config.voiceAttackCommands[event]) {
    await window.graves.voiceAttack(config.voiceAttackCommands[event])
    return { played: true, clip: `voiceattack:${config.voiceAttackCommands[event]}` }
  }
  if (config.soundPackEnabled && config.soundPackPath) {
    const override = config.soundPackOverrides[event]
    const paths = override ? [override] : matches[event] ?? []
    const chosen = pickClip(paths, lastClip.get(event) ?? null)
    if (chosen) {
      lastClip.set(event, chosen)
      window.speechSynthesis.cancel()
      const bytes = await window.graves.readSoundClip(chosen)
      if (config.commsFilter) await playChirp('open', config.ttsVolume)
      await playClip(bytes, config)
      if (config.commsFilter) await playChirp('close', config.ttsVolume)
      return { played: true, clip: chosen }
    }
  }

  const slot = nettySlotFor(event)
  const picked = await window.graves.pickNettyClip(slot)
  if (!picked) return { played: false, clip: null }
  window.speechSynthesis.cancel()
  const bytes = await window.graves.readNettyClip(picked.path)
  if (config.commsFilter) await playChirp('open', config.ttsVolume)
  await playClip(bytes, config)
  if (config.commsFilter) await playChirp('close', config.ttsVolume)
  return { played: true, clip: picked.path }
}

export function soundEventForCallout(id: string): string {
  return nettySlotForCallout(id) ?? eventForCallout(id) ?? 'ack_generic'
}

export type { SoundEvent }
