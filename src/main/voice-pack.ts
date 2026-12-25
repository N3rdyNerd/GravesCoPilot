import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { app } from 'electron'
import { parseNettyManifest, pickVariation, summarizeManifest, type NettyClip, type NettyManifest, type NettyPackStatus } from '../shared/voice-pack'
import { isNettySlot } from '../shared/netty-slots'

export class NettyPack {
  private lastClip = new Map<string, string>()
  private manifest: NettyManifest | null = null
  readonly root: string

  constructor() {
    this.root = nettyPackRoot()
    this.reload()
  }

  reload(): NettyPackStatus {
    const manifestPath = join(this.root, 'manifest.json')
    if (!existsSync(manifestPath)) {
      this.manifest = null
      return summarizeManifest(null, this.root)
    }
    try {
      this.manifest = parseNettyManifest(JSON.parse(readFileSync(manifestPath, 'utf8')))
    } catch {
      this.manifest = null
    }
    return this.status()
  }

  status(): NettyPackStatus {
    return summarizeManifest(this.manifest, this.root)
  }

  pick(slot: string): { clip: NettyClip; path: string } | null {
    if (!this.manifest || !isNettySlot(slot)) return null
    const clips = (this.manifest.slots[slot] ?? []).filter((clip) => existsSync(this.resolveClip(clip.file)))
    const chosen = pickVariation(clips, clips.find((clip) => clip.file === this.lastClip.get(slot)) ?? null)
    if (!chosen) return null
    this.lastClip.set(slot, chosen.file)
    return { clip: chosen, path: this.resolveClip(chosen.file) }
  }

  read(file: string): Buffer {
    const resolvedRoot = resolve(this.root)
    const resolved = resolve(file)
    if (resolved !== resolvedRoot && !resolved.startsWith(`${resolvedRoot}/`) && !resolved.startsWith(`${resolvedRoot}\\`)) {
      throw new Error('Clip is outside the built-in Netty pack.')
    }
    return readFileSync(resolved)
  }

  private resolveClip(file: string): string {
    return resolve(this.root, file)
  }
}

export function nettyPackRoot(): string {
  const packaged = join(process.resourcesPath ?? '', 'voice-packs', 'netty')
  if (existsSync(join(packaged, 'manifest.json')) || existsSync(packaged)) return packaged
  const fromApp = join(app.getAppPath(), 'resources', 'voice-packs', 'netty')
  if (existsSync(fromApp)) return fromApp
  return join(process.cwd(), 'resources', 'voice-packs', 'netty')
}
