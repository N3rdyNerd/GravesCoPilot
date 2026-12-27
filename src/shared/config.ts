import { DEFAULT_LAYOUTS, cloneLayouts } from './layouts'
import { emptyItinerary } from './itinerary'
import { DEFAULT_REFLEX } from './reflex'
import { DEFAULT_VAD_THRESHOLD } from './vad'
import { DEFAULT_POWER_KEYBINDS } from './keybinds'
import { DEFAULT_CALLOUTS, DEFAULT_THRESHOLDS, type AppConfig } from './types'

export function defaultConfig(): AppConfig {
  return {
    host: '127.0.0.1',
    port: 2942,
    passphrase: '',
    simulator: true,
    overlayHotkey: 'Control+Shift+H',
    pttHotkey: 'Control+Shift+Space',
    overlayLocked: true,
    overlayVisible: false,
    pinLayout: false,
    pinnedContext: 'pilot',
    layouts: cloneLayouts(DEFAULT_LAYOUTS),
    keyphrase: 'Netty',
    triggerMode: 'both',
    verbosity: 'full',
    ttsVoice: '',
    audioSinkId: '',
    calloutsEnabled: true,
    callouts: { ...DEFAULT_CALLOUTS },
    thresholds: { ...DEFAULT_THRESHOLDS },
    theme: 'graves',
    reducedMotion: false,
    autoSwitchMode: true,
    manualMode: 'scm',
    ttsRate: 1,
    ttsPitch: 1,
    ttsVolume: 1,
    commsFilter: false,
    soundPackPath: '',
    soundPackEnabled: false,
    ttsFallback: false,
    soundPackOverrides: {},
    voiceAttackPath: '',
    voiceAttackEnabled: false,
    voiceAttackCommands: {},
    itinerary: emptyItinerary(),
    chatter: 'normal',
    chatterMuted: false,
    markTimeoutSec: 45,
    wakeMigratedToNetty: true,
    speechEngine: 'whisper',
    learnedPhrases: [],
    reflex: structuredClone(DEFAULT_REFLEX),
    micDeviceId: '',
    vadThreshold: DEFAULT_VAD_THRESHOLD,
    layoutMode: 'curated',
    bridgeMode: 'ship',
    whisperThreads: 2,
    listenMode: 'vad',
    commandWithoutWake: false,
    powerKeybinds: { ...DEFAULT_POWER_KEYBINDS }
  }
}
