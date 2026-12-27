export interface EventLogEntry {
  at: number
  kind: 'mic' | 'parser' | 'audio' | 'mode'
  message: string
}

export function formatEventLog(entries: EventLogEntry[]): string {
  return entries
    .map((entry) => `${new Date(entry.at).toISOString()} [${entry.kind}] ${entry.message}`)
    .join('\n')
}

export function pushLog(entries: EventLogEntry[], entry: EventLogEntry, limit = 200): EventLogEntry[] {
  return [entry, ...entries].slice(0, limit)
}
