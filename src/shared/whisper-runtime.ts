import os from 'node:os'

export interface WhisperStatus {
  ready: boolean
  downloading: boolean
  progress: number
  message: string
}

export function whisperThreadCount(preset: 1 | 2 | 4 = 2): 1 | 2 | 4 {
  return preset === 1 || preset === 4 ? preset : 2
}

export function whisperSessionOptions(preset: 1 | 2 | 4 = 2): {
  intraOpNumThreads: number
  interOpNumThreads: number
  executionMode: 'sequential'
} {
  return {
    intraOpNumThreads: whisperThreadCount(preset),
    interOpNumThreads: 1,
    executionMode: 'sequential'
  }
}

export function applyWhisperWorkerLimits(preset: 1 | 2 | 4 = 2): void {
  const threads = String(whisperThreadCount(preset))
  process.env.OMP_NUM_THREADS = threads
  process.env.ORT_NUM_THREADS = threads
  try {
    os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL)
  } catch {
    // Some hosts refuse priority changes; the thread cap still applies.
  }
}
