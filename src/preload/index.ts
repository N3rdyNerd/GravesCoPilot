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
  onState: (handler: (state: CopilotState) => void) => subscribe('telemetry:state', handler),
  onStatus: (handler: (status: ConnectionStatus) => void) => subscribe('telemetry:status', handler),
  onActions: (handler: (actions: TriggerableAction[]) => void) => subscribe('telemetry:actions', handler),
  onSpeak: (handler: (payload: string | { text: string; soundEvent?: string }) => void) => subscribe('voice:speak', handler),
  onCallout: (handler: (event: { id: string; text: string; critical: boolean }) => void) => subscribe('voice:callout', handler),
  onPtt: (handler: (down: boolean) => void) => subscribe('voice:ptt', handler),
  onOverlay: (handler: (state: { visible: boolean; locked: boolean }) => void) => subscribe('overlay:state', handler),
  onConfig: (handler: (config: AppConfig) => void) => subscribe('config:state', handler),
  onVoicePhase: (handler: (phase: import('../shared/types').VoicePhase) => void) => subscribe('voice:phase', handler)
}

function subscribe<T>(channel: string, handler: (payload: T) => void): () => void {
  const listener = (_event: unknown, payload: T) => handler(payload)
  ipcRenderer.on(channel, listener)
  return () => ipcRenderer.removeListener(channel, listener)
}

contextBridge.exposeInMainWorld('graves', api)

export type GravesApi = typeof api
