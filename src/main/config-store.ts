import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { app } from 'electron'
import { defaultConfig } from '../shared/config'
import { ensureTrackerModules } from '../shared/layouts'
import { parseItinerary, emptyItinerary } from '../shared/itinerary'
import { isThemeId } from '../shared/themes'
import type { AppConfig } from '../shared/types'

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
      voiceAttackCommands: patch.voiceAttackCommands ?? this.data.voiceAttackCommands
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
        autoSwitchMode: parsed.autoSwitchMode !== false,
        ttsRate: clamp(parsed.ttsRate, 0.5, 2, base.ttsRate),
        ttsPitch: clamp(parsed.ttsPitch, 0, 2, base.ttsPitch),
        ttsVolume: clamp(parsed.ttsVolume, 0, 1, base.ttsVolume),
        commsFilter: Boolean(parsed.commsFilter),
        soundPackEnabled: Boolean(parsed.soundPackEnabled),
        ttsFallback: parsed.soundPackEnabled ? Boolean(parsed.ttsFallback) : parsed.ttsFallback !== false,
        soundPackOverrides: parsed.soundPackOverrides ?? {},
        voiceAttackCommands: parsed.voiceAttackCommands ?? {},
        itinerary: safeItinerary(parsed.itinerary),
        thresholds: { ...base.thresholds, ...(parsed.thresholds ?? {}) },
        layouts: ensureTrackerModules(parsed.layouts ?? base.layouts),
        chatter: isChatter(parsed.chatter) ? parsed.chatter : base.chatter,
        chatterMuted: Boolean(parsed.chatterMuted),
        markTimeoutSec: clamp(parsed.markTimeoutSec, 10, 120, base.markTimeoutSec),
        keyphrase: migrateWake(parsed),
        wakeMigratedToNetty: true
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

function safeItinerary(raw: unknown) {
  try {
    return raw ? parseItinerary(raw) : emptyItinerary()
  } catch {
    return emptyItinerary()
  }
}
