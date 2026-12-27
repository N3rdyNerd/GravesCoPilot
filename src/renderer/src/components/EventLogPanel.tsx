import { useState } from 'react'
import { COMMAND_CATALOG } from '../../../shared/copilot/commands'
import { extractMicPhrase } from '../../../shared/learned-phrases'
import { formatEventLog, type EventLogEntry } from '../../../shared/event-log'
import type { LearnedPhrase } from '../../../shared/types'

const TEACH_COMMANDS = [...new Set(COMMAND_CATALOG.map((entry) => entry.phrases[0]))]

export function EventLogPanel({
  entries,
  learnedPhrases,
  onClear,
  onTeach
}: {
  entries: EventLogEntry[]
  learnedPhrases: LearnedPhrase[]
  onClear: () => void
  onTeach: (heard: string, command: string) => void
}) {
  const [copied, setCopied] = useState(false)
  const [teaching, setTeaching] = useState<string | null>(null)
  const [command, setCommand] = useState(TEACH_COMMANDS[0] ?? 'shield status')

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
      <p className="help">Last {entries.length} mic, parser, and audio events. Teach Netty a heard or rejected phrase so she maps it permanently.</p>
      <div className="event-log-list">
        {(entries.length ? entries : [{ at: Date.now(), kind: 'mic' as const, message: 'No events yet.' }]).map((entry, index) => {
          const heard = entry.kind === 'mic' ? extractMicPhrase(entry.message) : null
          return (
            <div key={`${entry.at}-${index}`}>
              <time>{new Date(entry.at).toLocaleTimeString()}</time>
              <b>{entry.kind}</b>
              <span>{entry.message}</span>
              {heard && (
                <button className="teach" onClick={() => { setTeaching(heard); setCommand(TEACH_COMMANDS[0] ?? 'shield status') }}>
                  Teach →
                </button>
              )}
              {teaching === heard && heard && (
                <div className="teach-picker">
                  <span>Map “{heard}” to</span>
                  <select value={command} onChange={(event) => setCommand(event.target.value)}>
                    {TEACH_COMMANDS.map((phrase) => (
                      <option key={phrase} value={phrase}>{phrase}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => {
                      onTeach(heard, command)
                      setTeaching(null)
                    }}
                  >
                    Save
                  </button>
                  <button onClick={() => setTeaching(null)}>Cancel</button>
                </div>
              )}
            </div>
          )
        })}
      </div>
      {learnedPhrases.length > 0 && <p className="help">{learnedPhrases.length} learned phrases are active.</p>}
    </section>
  )
}
