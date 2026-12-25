import os from 'node:os'

export interface WhisperStatus {
  ready: boolean
  downloading: boolean
  progress: number
  message: string
}

export function whisperThreadCount(cpuCount = os.cpus().length): number {
  return Math.min(4, Math.max(2, Math.floor(cpuCount / 8)))
}

export function whisperSessionOptions(cpuCount = os.cpus().length): {
  intraOpNumThreads: number
  interOpNumThreads: number
  executionMode: 'sequential'
} {
  return {
    intraOpNumThreads: whisperThreadCount(cpuCount),
    interOpNumThreads: 1,
    executionMode: 'sequential'
  }
}

export function applyWhisperWorkerLimits(): void {
  process.env.OMP_NUM_THREADS = '2'
  process.env.ORT_NUM_THREADS = '2'
  try {
    os.setPriority(0, os.constants.priority.PRIORITY_BELOW_NORMAL)
  } catch {
    // Some hosts refuse priority changes; the thread cap still applies.
  }
}
