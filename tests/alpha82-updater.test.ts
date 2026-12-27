import { describe, expect, it } from 'vitest'
import { UPDATE_ARTIFACTS, friendlyUpdaterError, idleUpdaterStatus } from '../src/shared/updater'

describe('alpha.8.2 auto-updater', () => {
  it('keeps release artifact names aligned with latest.yml', () => {
    expect(UPDATE_ARTIFACTS).toEqual(['latest.yml', 'ORBIT-CoPilot-Setup.exe', 'ORBIT-CoPilot-Setup.exe.blockmap'])
  })

  it('reports the installed version while idle', () => {
    expect(idleUpdaterStatus('0.1.0-alpha.8.2').message).toContain('0.1.0-alpha.8.2')
  })

  it('turns network failures into a friendly update error', () => {
    expect(friendlyUpdaterError(new Error('getaddrinfo ENOTFOUND github.com'))).toBe('Could not reach GitHub to check for updates.')
  })
})
