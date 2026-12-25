export type UpdaterState = 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error'

export interface UpdaterStatus {
  state: UpdaterState
  version: string
  availableVersion: string | null
  percent: number | null
  message: string
}

export function idleUpdaterStatus(version: string): UpdaterStatus {
  return {
    state: 'idle',
    version,
    availableVersion: null,
    percent: null,
    message: `O.R.B.I.T. CoPilot ${version}`
  }
}

export function friendlyUpdaterError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error)
  if (/ENOTFOUND|ECONNREFUSED|net::|network/i.test(message)) {
    return 'Could not reach GitHub to check for updates.'
  }
  if (/404|latest\.yml|No published versions/i.test(message)) {
    return 'No update feed is published for this release yet.'
  }
  return message || 'Update check failed.'
}

export const UPDATE_ARTIFACTS = ['latest.yml', 'ORBIT-CoPilot-Setup.exe', 'ORBIT-CoPilot-Setup.exe.blockmap'] as const
