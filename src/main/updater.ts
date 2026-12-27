import { app } from 'electron'
import { autoUpdater } from 'electron-updater'
import { friendlyUpdaterError, idleUpdaterStatus, type UpdaterStatus } from '../shared/updater'

export class AppUpdater {
  status: UpdaterStatus = idleUpdaterStatus(app.getVersion())
  private started = false

  constructor(private readonly emit: (status: UpdaterStatus) => void) {}

  start(): void {
    if (this.started || !app.isPackaged) return
    this.started = true
    autoUpdater.allowPrerelease = true
    autoUpdater.autoDownload = true
    autoUpdater.autoInstallOnAppQuit = true
    autoUpdater.on('checking-for-update', () => this.set({ state: 'checking', message: 'Checking for updates…' }))
    autoUpdater.on('update-available', (info) =>
      this.set({ state: 'available', availableVersion: info.version, message: `Update ${info.version} found. Downloading…` })
    )
    autoUpdater.on('update-not-available', () => this.set({ state: 'up-to-date', availableVersion: null, percent: null, message: 'You are on the latest version.' }))
    autoUpdater.on('download-progress', (progress) =>
      this.set({
        state: 'downloading',
        percent: Math.max(0, Math.min(100, progress.percent)),
        message: `Downloading update ${Math.round(progress.percent)}%`
      })
    )
    autoUpdater.on('update-downloaded', (info) =>
      this.set({
        state: 'downloaded',
        availableVersion: info.version,
        percent: 100,
        message: `Update ${info.version} is ready. Restart to install.`
      })
    )
    autoUpdater.on('error', (error) => this.set({ state: 'error', message: friendlyUpdaterError(error) }))
    setTimeout(() => {
      void this.check()
    }, 5000)
  }

  async check(): Promise<UpdaterStatus> {
    if (!app.isPackaged) {
      this.set({ state: 'idle', message: 'Update checks run only in the installed Windows app.' })
      return this.status
    }
    try {
      this.set({ state: 'checking', message: 'Checking for updates…' })
      await autoUpdater.checkForUpdates()
    } catch (error) {
      this.set({ state: 'error', message: friendlyUpdaterError(error) })
    }
    return this.status
  }

  install(): void {
    if (this.status.state !== 'downloaded') return
    autoUpdater.quitAndInstall()
  }

  private set(patch: Partial<UpdaterStatus>): void {
    this.status = { ...this.status, version: app.getVersion(), ...patch }
    this.emit(this.status)
  }
}
