import { useState } from 'react'
import { formatEventLog, type EventLogEntry } from '../../../shared/event-log'

export function EventLogPanel({
  entries,
  onClear
}: {
  entries: EventLogEntry[]
  onClear: () => void
}) {
  const [copied, setCopied] = useState(false)

  return (
    <section className="event-log">
      <div className="event-log-head">
        <h2>Event & Voice Log</h2>
        <div className="itinerary-actions">
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(formatEventLog(entries))
              setCopied(true)
              window.setTimeout(() => setCopied(false), 1500)
            }}
          >
            {copied ? 'Copied' : 'Copy Log'}
          </button>
          <button onClick={onClear}>Clear</button>
        </div>
      </div>
      <p className="help">Last {entries.length} mic, parser, and audio events. Copy this log when reporting a recognition or callout problem.</p>
      <div className="event-log-list">
        {(entries.length ? entries : [{ at: Date.now(), kind: 'mic' as const, message: 'No events yet.' }]).map((entry, index) => (
          <div key={`${entry.at}-${index}`}>
            <time>{new Date(entry.at).toLocaleTimeString()}</time>
            <b>{entry.kind}</b>
            <span>{entry.message}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
