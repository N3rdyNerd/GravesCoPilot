import { join } from 'node:path'
import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  Tray
} from 'electron'
import { parseLayoutBook } from '../shared/layouts'
import { matchSoundPack } from '../shared/soundpack'
import type { AppConfig, VoicePhase } from '../shared/types'
import type { SimulatorControls } from '../shared/simulator/engine'
import { ConfigStore } from './config-store'
import { fireVoiceAttack, readClip, scanSoundPack } from './soundpack'
import { SpeechListener } from './speech'
import { TelemetryService } from './telemetry-service'

let cockpit: BrowserWindow | null = null
let overlay: BrowserWindow | null = null
let tray: Tray | null = null
let store: ConfigStore
let telemetry: TelemetryService
const speech = new SpeechListener()
let pttDown = false

function rendererUrl(page: 'index' | 'overlay'): { url?: string; file?: string } {
  if (process.env.ELECTRON_RENDERER_URL) {
    return { url: `${process.env.ELECTRON_RENDERER_URL}/${page === 'index' ? 'index.html' : 'overlay.html'}` }
  }
  return { file: join(__dirname, `../renderer/${page === 'index' ? 'index.html' : 'overlay.html'}`) }
}

function load(win: BrowserWindow, page: 'index' | 'overlay'): void {
  const target = rendererUrl(page)
  if (target.url) void win.loadURL(target.url)
  else if (target.file) void win.loadFile(target.file)
}

function createCockpit(): void {
  cockpit = new BrowserWindow({
    width: 1480,
    height: 980,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: '#070b12',
    title: 'GravesCoPilot',
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  load(cockpit, 'index')
  cockpit.on('closed', () => {
    cockpit = null
  })
}

function createOverlay(): void {
  const display = screen.getPrimaryDisplay().workArea
  overlay = new BrowserWindow({
    width: 540,
    height: 250,
    x: display.x + display.width - 520,
    y: display.y + display.height - 290,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    hasShadow: false,
    focusable: true,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  overlay.setAlwaysOnTop(true, 'screen-saver')
  overlay.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  applyOverlayLock(store.get().overlayLocked)
  load(overlay, 'overlay')
  overlay.hide()
  overlay.on('closed', () => {
    overlay = null
  })
}

function applyOverlayLock(locked: boolean): void {
  if (!overlay) return
  overlay.setIgnoreMouseEvents(locked, { forward: true })
  overlay.setFocusable(!locked)
}

function broadcast(channel: string, payload: unknown): void {
  for (const win of [cockpit, overlay]) {
    win?.webContents.send(channel, payload)
  }
}

function setOverlayVisible(visible: boolean): void {
  if (!overlay) return
  if (visible) overlay.showInactive()
  else overlay.hide()
  store.update({ overlayVisible: visible })
  broadcast('overlay:state', { visible, locked: store.get().overlayLocked })
}

function registerHotkeys(): void {
  globalShortcut.unregisterAll()
  const config = store.get()
  globalShortcut.register(config.overlayHotkey, () => {
    setOverlayVisible(!overlay?.isVisible())
  })
  globalShortcut.register(config.pttHotkey, () => {
    pttDown = true
    broadcast('voice:ptt', true)
    setTimeout(() => {
      pttDown = false
      broadcast('voice:ptt', false)
    }, 4000)
  })
}

function startSpeech(): void {
  const config = store.get()
  const result = speech.start(config.keyphrase, (text) => {
    if (pttDown) {
      void telemetry.handleUtterance(text, 'ptt')
      return
    }
    if (config.triggerMode === 'ptt') return
    void telemetry.handleUtterance(text, 'speech')
  })
  if (!result.ok) broadcast('voice:speak', result.message)
}

function createTray(): void {
  const icon = nativeImage.createEmpty()
  tray = new Tray(icon)
  tray.setToolTip('GravesCoPilot')
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Show cockpit', click: () => cockpit?.show() },
      { label: 'Toggle overlay', click: () => setOverlayVisible(!overlay?.isVisible()) },
      { type: 'separator' },
      { label: 'Quit', click: () => app.quit() }
    ])
  )
}

function bindIpc(): void {
  ipcMain.handle('config:get', () => store.get())
  ipcMain.handle('config:update', (_event, patch: Partial<AppConfig>) => {
    const next = store.update(patch)
    telemetry.applyConfig(next)
    broadcast('config:state', next)
    registerHotkeys()
    startSpeech()
    if (typeof patch.overlayLocked === 'boolean') applyOverlayLock(patch.overlayLocked)
    if (typeof patch.overlayVisible === 'boolean') setOverlayVisible(patch.overlayVisible)
    return next
  })
  ipcMain.handle('telemetry:snapshot', () => telemetry.snapshot())
  ipcMain.handle('telemetry:trigger', (_event, actionName: string) => telemetry.trigger(actionName))
  ipcMain.handle('telemetry:operator', (_event, mode: SimulatorControls['operatorMode']) => telemetry.switchOperatorMode(mode))
  ipcMain.handle('telemetry:power', (_event, allocation: { weapons: number; shields: number; engines: number }) =>
    telemetry.setAllocation(allocation)
  )
  ipcMain.handle('telemetry:reconnect', () => telemetry.start())
  ipcMain.handle('voice:command', async (_event, payload: { text: string; source: 'speech' | 'typed' | 'ptt' }) => {
    broadcast('voice:phase', 'triggered' satisfies VoicePhase)
    return telemetry.handleUtterance(payload.text, payload.source)
  })
  ipcMain.handle('simulator:set', (_event, patch) => {
    telemetry.setSimulatorControls(patch)
    return telemetry.getSimulatorControls()
  })
  ipcMain.handle('simulator:get', () => telemetry.getSimulatorControls())
  ipcMain.handle('overlay:toggle', () => {
    const visible = !overlay?.isVisible()
    setOverlayVisible(Boolean(visible))
    return Boolean(visible)
  })
  ipcMain.handle('overlay:lock', (_event, locked: boolean) => {
    store.update({ overlayLocked: locked })
    applyOverlayLock(locked)
    broadcast('overlay:state', { visible: Boolean(overlay?.isVisible()), locked })
  })
  ipcMain.handle('layouts:export', () => JSON.stringify(store.get().layouts, null, 2))
  ipcMain.handle('layouts:import', (_event, json: string) => {
    const layouts = parseLayoutBook(JSON.parse(json))
    const next = store.update({ layouts })
    telemetry.applyConfig(next)
    return next
  })
  ipcMain.handle('soundpack:choose', async () => {
    const result = cockpit
      ? await dialog.showOpenDialog(cockpit, { properties: ['openDirectory'] })
      : await dialog.showOpenDialog({ properties: ['openDirectory'] })
    if (result.canceled || !result.filePaths[0]) return null
    const path = result.filePaths[0]
    const clips = scanSoundPack(path)
    const next = store.update({ soundPackPath: path, soundPackEnabled: true, ttsFallback: false })
    telemetry.applyConfig(next)
    broadcast('config:state', next)
    return { path, clips, matches: matchSoundPack(clips) }
  })
  ipcMain.handle('soundpack:scan', () => {
    const path = store.get().soundPackPath
    if (!path) return { path: '', clips: [], matches: matchSoundPack([]) }
    const clips = scanSoundPack(path)
    return { path, clips, matches: matchSoundPack(clips) }
  })
  ipcMain.handle('soundpack:read', (_event, file: string) => {
    const root = store.get().soundPackPath
    if (!root) throw new Error('No sound pack folder selected.')
    return readClip(root, file)
  })
  ipcMain.handle('soundpack:voiceattack', (_event, command: string) => {
    fireVoiceAttack(store.get().voiceAttackPath, command)
  })
}

app.whenReady().then(() => {
  store = new ConfigStore()
  telemetry = new TelemetryService(store.get())
  telemetry.on('state', (state) => broadcast('telemetry:state', state))
  telemetry.on('status', (status) => broadcast('telemetry:status', status))
  telemetry.on('actions', (actions) => broadcast('telemetry:actions', actions))
  telemetry.on('speak', (payload: string | { text: string; soundEvent?: string }) => {
    const text = typeof payload === 'string' ? payload : payload.text
    const soundEvent = typeof payload === 'string' ? 'command_ack' : payload.soundEvent ?? 'command_ack'
    broadcast('voice:phase', 'speaking' satisfies VoicePhase)
    broadcast('voice:speak', { text, soundEvent })
  })
  telemetry.on('callout', (event) => {
    broadcast('voice:callout', event)
    broadcast('voice:phase', 'speaking' satisfies VoicePhase)
  })

  bindIpc()
  createCockpit()
  createOverlay()
  createTray()
  registerHotkeys()
  telemetry.start()
  startSpeech()
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  speech.stop()
  telemetry.stop()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
