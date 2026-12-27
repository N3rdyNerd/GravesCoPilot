import { spawn } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'
import type { SoundClip } from '../shared/soundpack'

const AUDIO = new Set(['.mp3', '.wav', '.ogg'])

export function scanSoundPack(root: string): SoundClip[] {
  const clips: SoundClip[] = []
  const walk = (dir: string) => {
    let names: string[] = []
    try {
      names = readdirSync(dir)
    } catch {
      return
    }
    for (const name of names) {
      const path = join(dir, name)
      let stat
      try {
        stat = statSync(path)
      } catch {
        continue
      }
      if (stat.isDirectory()) walk(path)
      else if (AUDIO.has(extname(name).toLowerCase())) {
        clips.push({ path, name, folder: relative(root, dir) })
      }
    }
  }
  walk(root)
  return clips
}

export function readClip(root: string, file: string): Buffer {
  const resolvedRoot = resolve(root)
  const resolved = resolve(file)
  if (resolved !== resolvedRoot && !resolved.startsWith(`${resolvedRoot}/`) && !resolved.startsWith(`${resolvedRoot}\\`)) {
    throw new Error('Clip is outside the chosen sound pack folder.')
  }
  return readFileSync(resolved)
}

export function fireVoiceAttack(exe: string, command: string): void {
  if (!exe || !command) return
  const child = spawn(exe, ['-command', command], { detached: true, stdio: 'ignore' })
  child.unref()
}
