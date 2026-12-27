import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VAD_THRESHOLD,
  SpeechVad,
  formatWhisperCapture,
  formatWhisperEmpty,
  formatWhisperError,
  resampleMono
} from '../src/shared/vad'

function tone(rms: number, length = 2048): Float32Array {
  const samples = new Float32Array(length)
  const amplitude = rms * Math.SQRT2
  for (let i = 0; i < length; i += 1) samples[i] = Math.sin((i / length) * Math.PI * 8) * amplitude
  return samples
}

describe('alpha.8.1 whisper mic capture', () => {
  it('detects headset speech above the quiet-clip floor', () => {
    const vad = new SpeechVad(DEFAULT_VAD_THRESHOLD)
    const speech = tone(0.02)
    let speaking = false
    for (let i = 0; i < 8; i += 1) speaking = vad.push(speech, 48000).speaking || speaking
    expect(speaking).toBe(true)
    let ended = false
    const silence = new Float32Array(2048)
    for (let i = 0; i < 20; i += 1) ended = vad.push(silence, 48000).ended || ended
    expect(ended).toBe(true)
  })

  it('ignores near-silent frames at the default VAD threshold', () => {
    const vad = new SpeechVad(DEFAULT_VAD_THRESHOLD)
    const quiet = tone(0.004)
    let speaking = false
    for (let i = 0; i < 8; i += 1) speaking = vad.push(quiet, 48000).speaking || speaking
    expect(speaking).toBe(false)
  })

  it('resamples microphone audio to 16 kHz mono', () => {
    const input = tone(0.2, 48000)
    const output = resampleMono(input, 48000, 16000)
    expect(output.length).toBe(16000)
    expect(output).toBeInstanceOf(Float32Array)
  })

  it('formats capture, empty, and error log lines', () => {
    expect(formatWhisperCapture(1.24, 0.08)).toBe('whisper captured 1.2s audio (peak 0.08)')
    expect(formatWhisperEmpty()).toContain('rejected')
    expect(formatWhisperError(new Error('model missing'))).toBe('whisper error: model missing')
  })
})
