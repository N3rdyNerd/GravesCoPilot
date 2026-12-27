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
  session,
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
import { NettyPack } from './voice-pack'
import { APP_NAME } from '../shared/branding'
import { formatEventLog, pushLog, type EventLogEntry } from '../shared/event-log'
import type { SpeechEvent } from '../shared/speech-events'
import { CommandDedupe } from '../shared/command-dedupe'
import { WhisperEngine } from './whisper'
import { resolveSpeechEngine } from '../shared/speech-engine'
import { formatWhisperCapture, formatWhisperEmpty, formatWhisperError, measure } from '../shared/vad'
import { isWhisperHallucination, shouldSkipQuietClip } from '../shared/whisper-hallucination'
import { pcmFromIpc } from '../shared/speech-engine'
import { AppUpdater } from './updater'

let cockpit: BrowserWindow | null = null
let overlay: BrowserWindow | null = null
let tray: Tray | null = null
let store: ConfigStore
let telemetry: TelemetryService
const speech = new SpeechListener()
const nettyPack = new NettyPack()
const whisper = new WhisperEngine()
const updater = new AppUpdater((status) => broadcast('updater:status', status))
let pttDown = false
let eventLog: EventLogEntry[] = []
let speechArmed = false
const commandDedupe = new CommandDedupe()
let cockpitLoads = 0
let whisperListening = false
const pttBound = new WeakSet<BrowserWindow>()

function recordLog(kind: EventLogEntry['kind'], message: string): void {
  eventLog = pushLog(eventLog, { at: Date.now(), kind, message })
  broadcast('voice:log', eventLog)
}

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
    title: APP_NAME,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  load(cockpit, 'index')
  cockpit.webContents.on('did-finish-load', () => {
    cockpitLoads += 1
    if (cockpitLoads > 1) startSpeech(true)
  })
  cockpit.webContents.on('render-process-gone', () => {
    speech.stop()
  })
  cockpit.on('closed', () => {
    cockpit = null
    speech.stop()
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
  globalShortcut.register(config.pttHotkey, () => setPtt(true))
  bindPttKeys(cockpit)
  bindPttKeys(overlay)
}

function setPtt(down: boolean): void {
  if (pttDown === down) return
  pttDown = down
  broadcast('voice:ptt', down)
  if (store.get().listenMode === 'ptt') broadcast('voice:whisper-listen', down && whisper.status.ready)
}

function bindPttKeys(win: BrowserWindow | null): void {
  if (!win || pttBound.has(win)) return
  pttBound.add(win)
  win.webContents.on('before-input-event', (event, input) => {
    const hotkey = store.get().pttHotkey
    if (!matchesHotkey(hotkey, input)) return
    if (input.type === 'keyDown') setPtt(true)
    if (input.type === 'keyUp') setPtt(false)
    event.preventDefault()
  })
}

function matchesHotkey(hotkey: string, input: { key: string; code: string; control: boolean; shift: boolean; alt: boolean }): boolean {
  const parts = hotkey.split('+').map((part) => part.trim().toLowerCase())
  const key = parts[parts.length - 1]
  if (parts.includes('control') !== input.control) return false
  if (parts.includes('shift') !== input.shift) return false
  if (parts.includes('alt') !== input.alt && key !== 'alt' && key !== 'right alt') return false
  const pressed = input.key.toLowerCase()
  const code = input.code.toLowerCase()
  if (key === 'right alt') return code === 'altright' || pressed === 'alt'
  if (key === 'scrolllock') return code === 'scrolllock' || pressed === 'scrolllock'
  if (key === 'pause') return code === 'pause' || pressed === 'pause'
  return pressed === key || code === key || code === `key${key}` || code === `f${key.replace('f', '')}`
}

function handleHeard(text: string, heldPtt = pttDown): void {
  const config = store.get()
  const source = heldPtt ? 'ptt' : 'speech'
  if (!heldPtt && (config.triggerMode === 'ptt' || config.listenMode === 'ptt')) return
  if (!commandDedupe.accept(text)) {
    recordLog('parser', `${text} → ignored duplicate utterance`)
    return
  }
  void telemetry.handleUtterance(text, source).then((parsed) => {
    recordLog('parser', `${text} → ${parsed.message}`)
    syncSpeechArmed()
  })
}

function startSpeech(force = false): void {
  const config = store.get()
  const engine = resolveSpeechEngine(config.speechEngine, whisper.status.ready)
  if (config.speechEngine === 'whisper' && !whisper.status.ready) {
    whisper.setThreads(config.whisperThreads ?? 2)
    void whisper.ensure((status) => broadcast('whisper:status', status)).then((status) => {
      broadcast('whisper:status', status)
      if (status.ready) startSpeech(true)
    }).catch((error: unknown) => {
      recordLog('mic', formatWhisperError(error))
    })
  }
  if (engine === 'whisper') {
    speech.stop()
    whisperListening = true
    broadcast('voice:whisper-listen', config.listenMode !== 'ptt' || pttDown)
    broadcast('voice:speech', { state: 'listening', message: 'Listening with local Whisper.' })
    broadcast('voice:phase', (speechArmed ? 'armed' : 'listening') satisfies VoicePhase)
    recordLog('mic', 'listening: Local Whisper')
    return
  }
  whisperListening = false
  broadcast('voice:whisper-listen', false)
  const result = speech.start(
    config.keyphrase,
    (text) => handleHeard(text),
    (event: SpeechEvent) => {
      if (event.type === 'ready') recordLog('mic', `ready ${event.recognizer} · ${event.phrases} phrases`)
      if (event.type === 'heard') recordLog('mic', `heard "${event.text}" · ${event.confidence.toFixed(2)} · ${event.grammar}`)
      if (event.type === 'rejected') recordLog('mic', `rejected "${event.text}" · ${event.confidence.toFixed(2)}`)
      if (event.type === 'error') recordLog('mic', `error ${event.message}`)
    },
    (status) => {
      broadcast('voice:speech', status)
      if (status.state === 'listening') broadcast('voice:phase', (speechArmed ? 'armed' : 'listening') satisfies VoicePhase)
      if (status.state === 'starting') broadcast('voice:phase', 'starting' satisfies VoicePhase)
      if (status.state === 'error') broadcast('voice:phase', 'error' satisfies VoicePhase)
      if (status.state === 'stopped') broadcast('voice:phase', 'idle' satisfies VoicePhase)
      recordLog('mic', `${status.state}: ${status.message}`)
    },
    speechArmed,
    force
  )
  if (result.state === 'error') recordLog('mic', result.message)
}

function createTray(): void {
  const icon = nativeImage.createEmpty()
  tray = new Tray(icon)
  tray.setToolTip(APP_NAME)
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
    if (typeof patch.keyphrase === 'string' || typeof patch.triggerMode === 'string' || typeof patch.speechEngine === 'string' || typeof patch.listenMode === 'string') startSpeech(true)
    if (patch.whisperThreads === 1 || patch.whisperThreads === 2 || patch.whisperThreads === 4) {
      whisper.setThreads(patch.whisperThreads)
      void whisper.ensure((status) => broadcast('whisper:status', status))
    }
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
  ipcMain.handle('telemetry:power-keybind', (_event, slot: 'shieldsMax' | 'weaponsMax' | 'enginesMax' | 'reset') =>
    telemetry.testPowerKeybind(slot)
  )
  ipcMain.handle('telemetry:reconnect', () => telemetry.start())
  ipcMain.handle('voice:command', async (_event, payload: { text: string; source: 'speech' | 'typed' | 'ptt' }) => {
    broadcast('voice:phase', 'triggered' satisfies VoicePhase)
    const result = await telemetry.handleUtterance(payload.text, payload.source)
    recordLog('parser', `${payload.text} → ${result.message}`)
    syncSpeechArmed()
    return result
  })
  ipcMain.handle('voice:restart', () => {
    startSpeech(true)
    return speech.status
  })
  ipcMain.handle('voice:speech', () => speech.status)
  ipcMain.handle('voice:log', () => eventLog)
  ipcMain.handle('voice:log-clear', () => {
    eventLog = []
    broadcast('voice:log', eventLog)
    return eventLog
  })
  ipcMain.handle('voice:log-export', () => formatEventLog(eventLog))
  ipcMain.handle('voice:log-add', (_event, entry: { kind: EventLogEntry['kind']; message: string }) => {
    recordLog(entry.kind, entry.message)
    return eventLog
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
  ipcMain.handle('netty:status', () => nettyPack.reload())
  ipcMain.handle('netty:pick', (_event, slot: string) => nettyPack.pick(slot))
  ipcMain.handle('netty:read', (_event, file: string) => nettyPack.read(file))
  ipcMain.handle('voice:mark', () => telemetry.markState())
  ipcMain.handle('whisper:status', () => whisper.status)
  ipcMain.handle('whisper:ensure', async () => {
    try {
      const status = await whisper.ensure((next) => broadcast('whisper:status', next))
      broadcast('whisper:status', status)
      if (status.ready && store.get().speechEngine === 'whisper') startSpeech(true)
      return status
    } catch (error) {
      recordLog('mic', formatWhisperError(error))
      broadcast('whisper:status', whisper.status)
      return whisper.status
    }
  })
  ipcMain.handle('whisper:listen', () => whisperListening)
  ipcMain.handle('whisper:transcribe', async (_event, payload: { samples: Float32Array | number[]; sampleRate: number; peak?: number; ptt?: boolean }) => {
    const samples = pcmFromIpc(payload.samples)
    const level = measure(samples)
    const peak = typeof payload.peak === 'number' ? payload.peak : level.peak
    const seconds = payload.sampleRate > 0 ? samples.length / payload.sampleRate : 0
    recordLog('mic', formatWhisperCapture(seconds, peak))
    if (shouldSkipQuietClip({ peak, rms: level.rms })) {
      recordLog('mic', `skipped quiet clip (peak ${peak.toFixed(2)}, rms ${level.rms.toFixed(3)})`)
      return ''
    }
    try {
      const text = await whisper.transcribe(samples, payload.sampleRate)
      if (!text) {
        recordLog('mic', formatWhisperEmpty())
        return text
      }
      if (isWhisperHallucination(text, { peak, seconds })) {
        recordLog('mic', `ignored hallucination "${text}"`)
        return ''
      }
      recordLog('mic', `heard "${text}" · whisper`)
      handleHeard(text, Boolean(payload.ptt) || pttDown)
      return text
    } catch (error) {
      recordLog('mic', formatWhisperError(error))
      throw error
    }
  })
  ipcMain.handle('soundpack:voiceattack', (_event, command: string) => {
    fireVoiceAttack(store.get().voiceAttackPath, command)
  })
  ipcMain.handle('updater:getStatus', () => updater.status)
  ipcMain.handle('updater:check', () => updater.check())
  ipcMain.handle('updater:install', () => {
    updater.install()
    return updater.status
  })
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media')
  })
  session.defaultSession.setPermissionCheckHandler((_webContents, permission) => permission === 'media')
  store = new ConfigStore()
  telemetry = new TelemetryService(store.get())
  telemetry.on('state', (state) => broadcast('telemetry:state', state))
  telemetry.on('status', (status) => broadcast('telemetry:status', status))
  telemetry.on('actions', (actions) => broadcast('telemetry:actions', actions))
  telemetry.on('speak', (payload: string | { text: string; soundEvent?: string }) => {
    const text = typeof payload === 'string' ? payload : payload.text
    const soundEvent = typeof payload === 'string' ? 'ack_generic' : payload.soundEvent ?? 'ack_generic'
    broadcast('voice:phase', 'speaking' satisfies VoicePhase)
    broadcast('voice:speak', { text, soundEvent })
  })
  telemetry.on('mode-decision', (decision: { logLine: string }) => {
    recordLog('mode', decision.logLine)
  })
  telemetry.on('callout', (event) => {
    recordLog('parser', `⚠ ${event.text}`)
    broadcast('voice:callout', event)
    broadcast('voice:phase', 'speaking' satisfies VoicePhase)
  })
  telemetry.on('callout-dropped', (event: { id: string }) => {
    recordLog('parser', `dropped duplicate callout ${event.id}`)
  })
  telemetry.on('power-unconfirmed', (label: string) => {
    recordLog('parser', `Power command sent but no change detected - check keybinds · ${label}`)
  })
  telemetry.on('reflex', (payload: { id: string; mode: string; label: string; phase: string }) => {
    recordLog('parser', `Reflex ${payload.phase} · ${payload.id} · ${payload.label} · ${payload.mode}`)
  })
  telemetry.on('mark', (payload) => {
    recordLog('parser', `On My Mark ${payload.transition}${payload.label ? ` · ${payload.label}` : ''}`)
    broadcast('voice:mark', payload)
    broadcast('voice:phase', (payload.armed ? 'armed' : 'listening') satisfies VoicePhase)
    syncSpeechArmed()
  })
  telemetry.on('voice-phase', (phase: VoicePhase) => broadcast('voice:phase', phase))
  telemetry.on('config-patch', (patch: Partial<AppConfig>) => {
    const next = store.update(patch)
    telemetry.applyConfig(next)
    broadcast('config:state', next)
  })

  bindIpc()
  createCockpit()
  createOverlay()
  createTray()
  registerHotkeys()
  telemetry.start()
  startSpeech()
  updater.start()
})

app.on('before-quit', () => {
  speech.stop()
  whisper.stop()
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
  speech.stop()
  whisper.stop()
  broadcast('voice:whisper-listen', false)
  telemetry.stop()
})

function syncSpeechArmed(): void {
  const armed = telemetry.markState().armed
  if (armed === speechArmed) return
  speechArmed = armed
  startSpeech(true)
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
