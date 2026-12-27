import type { EventLogEntry } from './event-log'

export interface CockpitFeedLine {
  at: number
  text: string
  time: string
  icon: 'netty' | 'alert' | 'ship' | 'voice'
  muteable: boolean
}

const HIDDEN = [
  /whisper error/i,
  /whisper mic open/i,
  /listening: Local Whisper/i,
  /Windows speech recognition/i,
  /^error:/i,
  /Requested device not found/i,
  /\/workspace\//i,
  /voice-packs\//i,
  /audio\/.+\.(mp3|wav|ogg)/i,
  /chatter[-_]/i,
  /raw masterMode=/i,
  /→ .+ clip /i,
  /dropped: Netty already speaking/i,
  /dropped duplicate callout/i,
  /skipped: no clip/i,
  /Windows speech recognition/i,
  /^Mode .+ · /i,
  /normalized=/i,
  /master mode /i,
  /Mic listener stopped/i,
  /listener stopped/i
]

export function cockpitFeedLines(entries: EventLogEntry[], limit = 6): CockpitFeedLine[] {
  const lines: CockpitFeedLine[] = []
  for (const entry of entries) {
    const line = formatCockpitFeed(entry)
    if (!line) continue
    lines.push(line)
    if (lines.length >= limit) break
  }
  return lines
}

export function formatCockpitFeed(entry: EventLogEntry): CockpitFeedLine | null {
  const raw = entry.message.trim()
  if (!raw || HIDDEN.some((pattern) => pattern.test(raw))) return null

  let text = raw
  const parsed = raw.match(/^(.*?)\s+→\s+(.*)$/)
  if (parsed) {
    const heard = parsed[1].replace(/^heard\s+/i, '').replace(/^"|"$/g, '')
    const result = parsed[2]
    if (/Unknown command/i.test(result)) text = `NETTY: ${result}`
    else if (/Simulator applied/i.test(result)) text = `NETTY: ${heard}`
    else text = result.startsWith('NETTY:') ? result : `NETTY: ${result}`
  } else if (raw.startsWith('⚠')) {
    text = `NETTY: ${raw.replace(/^⚠\s*/, '')}`
  } else if (/^heard "/i.test(raw)) {
    text = raw.replace(/^heard\s+/i, '')
  }

  const alert = /hydrogen|shield|oxygen|radiation|g load|hull|health|fuel/i.test(text)
  return {
    at: entry.at,
    text,
    time: formatClock(entry.at),
    icon: alert ? 'alert' : entry.kind === 'mic' ? 'voice' : text.startsWith('NETTY:') ? 'netty' : 'ship',
    muteable: alert
  }
}

function formatClock(at: number): string {
  if (!at) return ''
  const date = new Date(at)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}
