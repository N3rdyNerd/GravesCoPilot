import { NETTY_SLOTS, isNettySlot, type NettySlot } from './netty-slots'

export interface NettyClip {
  file: string
  text: string
}

export interface NettyManifest {
  packId: string
  name: string
  version: string
  slots: Partial<Record<NettySlot, NettyClip[]>>
}

export interface NettyPackStatus {
  present: boolean
  path: string
  packId: string | null
  name: string | null
  version: string | null
  filledSlots: number
  clipCount: number
  missingSlots: NettySlot[]
}

export function emptyNettyManifest(): NettyManifest {
  return {
    packId: 'netty-default',
    name: 'Netty (Built-in Default AI)',
    version: '1.0.0',
    slots: Object.fromEntries(NETTY_SLOTS.map((slot) => [slot, []]))
  }
}

export function parseNettyManifest(raw: unknown): NettyManifest {
  if (!raw || typeof raw !== 'object') throw new Error('Netty manifest must be an object')
  const rec = raw as Partial<NettyManifest>
  const slots: Partial<Record<NettySlot, NettyClip[]>> = {}
  const source = rec.slots && typeof rec.slots === 'object' ? rec.slots : {}
  for (const [key, value] of Object.entries(source)) {
    if (!isNettySlot(key) || !Array.isArray(value)) continue
    slots[key] = value
      .filter((clip): clip is NettyClip => Boolean(clip && typeof clip === 'object' && typeof clip.file === 'string'))
      .map((clip) => ({ file: clip.file, text: typeof clip.text === 'string' ? clip.text : '' }))
  }
  return {
    packId: typeof rec.packId === 'string' ? rec.packId : 'netty-default',
    name: typeof rec.name === 'string' ? rec.name : 'Netty (Built-in Default AI)',
    version: typeof rec.version === 'string' ? rec.version : '1.0.0',
    slots
  }
}

export function pickVariation<T>(clips: T[], last: T | null, random = Math.random): T | null {
  if (!clips.length) return null
  const pool = clips.length > 1 && last !== null ? clips.filter((clip) => clip !== last) : clips
  const choices = pool.length ? pool : clips
  return choices[Math.floor(random() * choices.length)] ?? choices[0] ?? null
}

export function summarizeManifest(manifest: NettyManifest | null, path: string): NettyPackStatus {
  if (!manifest) {
    return {
      present: false,
      path,
      packId: null,
      name: null,
      version: null,
      filledSlots: 0,
      clipCount: 0,
      missingSlots: [...NETTY_SLOTS]
    }
  }
  const missingSlots = NETTY_SLOTS.filter((slot) => !(manifest.slots[slot]?.length))
  const clipCount = NETTY_SLOTS.reduce((sum, slot) => sum + (manifest.slots[slot]?.length ?? 0), 0)
  return {
    present: true,
    path,
    packId: manifest.packId,
    name: manifest.name,
    version: manifest.version,
    filledSlots: NETTY_SLOTS.length - missingSlots.length,
    clipCount,
    missingSlots
  }
}
