import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { app } from 'electron'
import { defaultConfig } from '../shared/config'
import { ensureTrackerModules } from '../shared/layouts'
import { parseItinerary, emptyItinerary } from '../shared/itinerary'
import { isThemeId } from '../shared/themes'
import { DEFAULT_REFLEX } from '../shared/reflex'
import { DEFAULT_CALLOUTS, type AppConfig, type BridgeModeId, type CalloutFlags, type LearnedPhrase, type ReflexSettings } from '../shared/types'

export class ConfigStore {
  private readonly path: string
  private data: AppConfig

  constructor() {
    this.path = join(app.getPath('userData'), 'gravescopilot.json')
    this.data = this.read()
    this.write()
  }

  get(): AppConfig {
    return this.data
  }

  update(patch: Partial<AppConfig>): AppConfig {
    this.data = {
      ...this.data,
      ...patch,
      thresholds: { ...this.data.thresholds, ...(patch.thresholds ?? {}) },
      layouts: patch.layouts ?? this.data.layouts,
      itinerary: patch.itinerary ? safeItinerary(patch.itinerary) : this.data.itinerary,
      soundPackOverrides: patch.soundPackOverrides ?? this.data.soundPackOverrides,
      voiceAttackCommands: patch.voiceAttackCommands ?? this.data.voiceAttackCommands,
      learnedPhrases: patch.learnedPhrases ?? this.data.learnedPhrases,
      reflex: patch.reflex ? mergeReflex(this.data.reflex, patch.reflex) : this.data.reflex,
      callouts: patch.callouts ? { ...this.data.callouts, ...patch.callouts } : this.data.callouts
    }
    this.write()
    return this.data
  }

  private read(): AppConfig {
    try {
      const parsed = JSON.parse(readFileSync(this.path, 'utf8')) as Partial<AppConfig>
      const base = defaultConfig()
      return {
        ...base,
        ...parsed,
        theme: isThemeId(parsed.theme) ? parsed.theme : base.theme,
        reducedMotion: Boolean(parsed.reducedMotion),
        ttsRate: clamp(parsed.ttsRate, 0.5, 2, base.ttsRate),
        ttsPitch: clamp(parsed.ttsPitch, 0, 2, base.ttsPitch),
        ttsVolume: clamp(parsed.ttsVolume, 0, 1, base.ttsVolume),
        commsFilter: Boolean(parsed.commsFilter),
        soundPackEnabled: Boolean(parsed.soundPackEnabled),
        ttsFallback: parsed.soundPackEnabled ? Boolean(parsed.ttsFallback) : parsed.ttsFallback !== false,
        soundPackOverrides: parsed.soundPackOverrides ?? {},
        voiceAttackCommands: parsed.voiceAttackCommands ?? {},
        itinerary: safeItinerary(parsed.itinerary),
        thresholds: migrateThresholds(base.thresholds, parsed.thresholds),
        callouts: mergeCallouts(parsed.callouts),
        layouts: ensureTrackerModules(parsed.layouts ?? base.layouts),
        chatter: isChatter(parsed.chatter) ? parsed.chatter : base.chatter,
        chatterMuted: Boolean(parsed.chatterMuted),
        markTimeoutSec: clamp(parsed.markTimeoutSec, 10, 120, base.markTimeoutSec),
        keyphrase: migrateWake(parsed),
        wakeMigratedToNetty: true,
        speechEngine: parsed.speechEngine === 'windows' ? 'windows' : 'whisper',
        learnedPhrases: Array.isArray(parsed.learnedPhrases) ? parsed.learnedPhrases.filter(isLearned) : [],
        reflex: mergeReflex(DEFAULT_REFLEX, parsed.reflex),
        micDeviceId: typeof parsed.micDeviceId === 'string' ? parsed.micDeviceId : '',
        vadThreshold: migrateVad(parsed.vadThreshold, base.vadThreshold),
        layoutMode: parsed.layoutMode === 'custom' ? 'custom' : 'curated',
        bridgeMode: isBridgeMode(parsed.bridgeMode) ? parsed.bridgeMode : base.bridgeMode,
        autoSwitchMode: parsed.callouts ? parsed.autoSwitchMode !== false : true,
        whisperThreads: parsed.whisperThreads === 1 || parsed.whisperThreads === 4 ? parsed.whisperThreads : 2,
        listenMode: parsed.listenMode === 'ptt' ? 'ptt' : 'vad',
        commandWithoutWake: Boolean(parsed.commandWithoutWake),
        powerKeybinds: { ...base.powerKeybinds, ...(parsed.powerKeybinds ?? {}) }
      }
    } catch {
      return defaultConfig()
    }
  }

  private write(): void {
    mkdirSync(dirname(this.path), { recursive: true })
    writeFileSync(this.path, JSON.stringify(this.data, null, 2))
  }
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback
}

function isChatter(value: unknown): value is AppConfig['chatter'] {
  return value === 'off' || value === 'rare' || value === 'normal' || value === 'chatty'
}

function migrateWake(parsed: Partial<AppConfig>): string {
  if (parsed.wakeMigratedToNetty) return typeof parsed.keyphrase === 'string' && parsed.keyphrase.trim() ? parsed.keyphrase : 'Netty'
  if (!parsed.keyphrase || parsed.keyphrase === 'Computer') return 'Netty'
  return parsed.keyphrase
}

function isBridgeMode(value: unknown): value is BridgeModeId {
  return value === 'ship' || value === 'nav' || value === 'scm-flight' || value === 'scm-combat' || value === 'mining' || value === 'salvage' || value === 'cargo' || value === 'on-foot' || value === 'fps-combat'
}

function mergeCallouts(parsed?: Partial<CalloutFlags> | null): CalloutFlags {
  return { ...DEFAULT_CALLOUTS, ...(parsed ?? {}) }
}

function migrateThresholds(base: AppConfig['thresholds'], parsed?: Partial<AppConfig['thresholds']> | null): AppConfig['thresholds'] {
  const next = { ...base, ...(parsed ?? {}) }
  if (parsed?.gWarn === 6) next.gWarn = 10
  if (typeof parsed?.gCooldownMs !== 'number') next.gCooldownMs = base.gCooldownMs
  if (typeof parsed?.gSustainMs !== 'number') next.gSustainMs = base.gSustainMs
  if (parsed?.cooldownMs === 8000) next.cooldownMs = base.cooldownMs
  return next
}

function migrateVad(value: unknown, fallback: number): number {
  if (value === 0.006) return fallback
  return clamp(value, 0.002, 0.05, fallback)
}

function isLearned(value: unknown): value is LearnedPhrase {
  if (!value || typeof value !== 'object') return false
  const rec = value as Partial<LearnedPhrase>
  return typeof rec.id === 'string' && typeof rec.heard === 'string' && typeof rec.command === 'string'
}

function mergeReflex(base: ReflexSettings, patch?: Partial<ReflexSettings> | null): ReflexSettings {
  const next = { ...base, ...(patch ?? {}) }
  return {
    mode: next.mode === 'confirm' || next.mode === 'auto' ? next.mode : 'off',
    missileLock: { ...base.missileLock, ...(patch?.missileLock ?? {}) },
    shieldsLow: { ...base.shieldsLow, ...(patch?.shieldsLow ?? {}) },
    quantumInterdict: { ...base.quantumInterdict, ...(patch?.quantumInterdict ?? {}) },
    hullCritical: { ...base.hullCritical, ...(patch?.hullCritical ?? {}) },
    healthCritical: { ...base.healthCritical, ...(patch?.healthCritical ?? {}) }
  }
}

function safeItinerary(raw: unknown) {
  try {
    return raw ? parseItinerary(raw) : emptyItinerary()
  } catch {
    return emptyItinerary()
  }
}
