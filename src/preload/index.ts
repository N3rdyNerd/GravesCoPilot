import { contextBridge, ipcRenderer } from 'electron'
import type { AppConfig, ConnectionStatus, CopilotState, TriggerableAction } from '../shared/types'
import type { SimulatorControls } from '../shared/simulator/engine'
import type { SoundClip, SoundEvent } from '../shared/soundpack'

const api = {
  getConfig: (): Promise<AppConfig> => ipcRenderer.invoke('config:get'),
  updateConfig: (patch: Partial<AppConfig>): Promise<AppConfig> => ipcRenderer.invoke('config:update', patch),
  getSnapshot: (): Promise<{ state: CopilotState; status: ConnectionStatus; actions: TriggerableAction[] }> =>
    ipcRenderer.invoke('telemetry:snapshot'),
  trigger: (actionName: string): Promise<{ ok: boolean; message: string }> => ipcRenderer.invoke('telemetry:trigger', actionName),
  command: (text: string, source: 'speech' | 'typed' | 'ptt'): Promise<{ spoken?: string; message: string; soundEvent?: string }> =>
    ipcRenderer.invoke('voice:command', { text, source }),
  setSimulator: (patch: Partial<SimulatorControls>): Promise<SimulatorControls> => ipcRenderer.invoke('simulator:set', patch),
  getSimulator: (): Promise<SimulatorControls> => ipcRenderer.invoke('simulator:get'),
  reconnect: (): Promise<void> => ipcRenderer.invoke('telemetry:reconnect'),
  toggleOverlay: (): Promise<boolean> => ipcRenderer.invoke('overlay:toggle'),
  setOverlayLocked: (locked: boolean): Promise<void> => ipcRenderer.invoke('overlay:lock', locked),
  exportLayouts: (): Promise<string> => ipcRenderer.invoke('layouts:export'),
  importLayouts: (json: string): Promise<AppConfig> => ipcRenderer.invoke('layouts:import', json),
  chooseSoundPack: (): Promise<{ path: string; clips: SoundClip[]; matches: Record<SoundEvent, string[]> } | null> =>
    ipcRenderer.invoke('soundpack:choose'),
  scanSoundPack: (): Promise<{ path: string; clips: SoundClip[]; matches: Record<SoundEvent, string[]> }> =>
    ipcRenderer.invoke('soundpack:scan'),
  readSoundClip: (file: string): Promise<Uint8Array> => ipcRenderer.invoke('soundpack:read', file),
  voiceAttack: (command: string): Promise<void> => ipcRenderer.invoke('soundpack:voiceattack', command),
  switchOperatorMode: (mode: SimulatorControls['operatorMode']): Promise<{ ok: boolean; message: string }> =>
    ipcRenderer.invoke('telemetry:operator', mode),
  setPower: (allocation: { weapons: number; shields: number; engines: number }): Promise<{ ok: boolean; message: string }> =>
    ipcRenderer.invoke('telemetry:power', allocation),
  testPowerKeybind: (slot: string): Promise<{ ok: boolean; message: string }> => ipcRenderer.invoke('telemetry:power-keybind', slot),
  restartSpeech: (): Promise<{ state: string; message: string }> => ipcRenderer.invoke('voice:restart'),
  getSpeechStatus: (): Promise<{ state: string; message: string }> => ipcRenderer.invoke('voice:speech'),
  getEventLog: (): Promise<import('../shared/event-log').EventLogEntry[]> => ipcRenderer.invoke('voice:log'),
  clearEventLog: (): Promise<import('../shared/event-log').EventLogEntry[]> => ipcRenderer.invoke('voice:log-clear'),
  exportEventLog: (): Promise<string> => ipcRenderer.invoke('voice:log-export'),
  addEventLog: (kind: 'mic' | 'parser' | 'audio' | 'mode', message: string): Promise<import('../shared/event-log').EventLogEntry[]> =>
    ipcRenderer.invoke('voice:log-add', { kind, message }),
  onSpeechStatus: (handler: (status: { state: string; message: string }) => void) => subscribe('voice:speech', handler),
  onEventLog: (handler: (entries: import('../shared/event-log').EventLogEntry[]) => void) => subscribe('voice:log', handler),
  onState: (handler: (state: CopilotState) => void) => subscribe('telemetry:state', handler),
  onStatus: (handler: (status: ConnectionStatus) => void) => subscribe('telemetry:status', handler),
  onActions: (handler: (actions: TriggerableAction[]) => void) => subscribe('telemetry:actions', handler),
  onSpeak: (handler: (payload: string | { text: string; soundEvent?: string }) => void) => subscribe('voice:speak', handler),
  onCallout: (handler: (event: { id: string; text: string; critical: boolean }) => void) => subscribe('voice:callout', handler),
  onPtt: (handler: (down: boolean) => void) => subscribe('voice:ptt', handler),
  onOverlay: (handler: (state: { visible: boolean; locked: boolean }) => void) => subscribe('overlay:state', handler),
  onConfig: (handler: (config: AppConfig) => void) => subscribe('config:state', handler),
  onVoicePhase: (handler: (phase: import('../shared/types').VoicePhase) => void) => subscribe('voice:phase', handler),
  getNettyStatus: (): Promise<import('../shared/voice-pack').NettyPackStatus> => ipcRenderer.invoke('netty:status'),
  pickNettyClip: (slot: string): Promise<{ clip: { file: string; text: string }; path: string } | null> =>
    ipcRenderer.invoke('netty:pick', slot),
  readNettyClip: (file: string): Promise<Uint8Array> => ipcRenderer.invoke('netty:read', file),
  getMarkState: (): Promise<{ armed: boolean; label: string | null; remainingMs: number }> => ipcRenderer.invoke('voice:mark'),
  onMark: (handler: (state: { armed: boolean; transition: string; label: string | null; timeoutMs?: number }) => void) =>
    subscribe('voice:mark', handler),
  getWhisperStatus: (): Promise<{ ready: boolean; downloading: boolean; progress: number; message: string }> =>
    ipcRenderer.invoke('whisper:status'),
  ensureWhisper: (): Promise<{ ready: boolean; downloading: boolean; progress: number; message: string }> =>
    ipcRenderer.invoke('whisper:ensure'),
  transcribeWhisper: (samples: Float32Array, sampleRate: number, peak?: number, ptt?: boolean): Promise<string> =>
    ipcRenderer.invoke('whisper:transcribe', { samples, sampleRate, peak, ptt }),
  onWhisperStatus: (handler: (status: { ready: boolean; downloading: boolean; progress: number; message: string }) => void) =>
    subscribe('whisper:status', handler),
  onWhisperListen: (handler: (listening: boolean) => void) => subscribe('voice:whisper-listen', handler),
  getWhisperListen: (): Promise<boolean> => ipcRenderer.invoke('whisper:listen'),
  getUpdaterStatus: (): Promise<import('../shared/updater').UpdaterStatus> => ipcRenderer.invoke('updater:getStatus'),
  checkForUpdates: (): Promise<import('../shared/updater').UpdaterStatus> => ipcRenderer.invoke('updater:check'),
  installUpdate: (): Promise<import('../shared/updater').UpdaterStatus> => ipcRenderer.invoke('updater:install'),
  onUpdaterStatus: (handler: (status: import('../shared/updater').UpdaterStatus) => void) => subscribe('updater:status', handler)
}

function subscribe<T>(channel: string, handler: (payload: T) => void): () => void {
  const listener = (_event: unknown, payload: T) => handler(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

contextBridge.exposeInMainWorld('graves', api)

export type GravesApi = typeof api
