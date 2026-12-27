import { describe, expect, it } from 'vitest'
import { pcmFromIpc, whisperTranscribeOptions } from '../src/shared/speech-engine'

describe('alpha.8.2 whisper transcription options', () => {
  it('omits task and language for English-only Whisper models', () => {
    for (const model of ['Xenova/whisper-tiny.en', 'Xenova/whisper-base.en', 'openai/whisper-small.en']) {
      const options = whisperTranscribeOptions(model)
      expect(options).not.toHaveProperty('task')
      expect(options).not.toHaveProperty('language')
    }
  })

  it('includes task and language for multilingual Whisper models', () => {
    const options = whisperTranscribeOptions('Xenova/whisper-tiny')
    expect(options.language).toBe('english')
    expect(options.task).toBe('transcribe')
  })

  it('rebuilds Float32 PCM after Electron IPC cloning', () => {
    const original = new Float32Array([0.1, -0.2, 0.05, 0])
    const cloned = structuredClone(original)
    const restored = pcmFromIpc(cloned)
    expect(restored).toBeInstanceOf(Float32Array)
    expect([...restored]).toEqual([...original])
    expect([...pcmFromIpc(new Uint8Array(original.buffer))]).toEqual([...original])
  })
})
