import { useMemo, useState } from 'react'
import { COMMAND_CATALOG } from '../../../shared/copilot/commands'

const POWER_ROWS = [
  { label: 'Half power to shields', example: 'half power to shields' },
  { label: 'Give remaining power to engines', example: 'give remaining power to engines' },
  { label: 'Reset power levels', example: 'reset power levels' },
  { label: 'Power up the ship', example: 'power up the ship' }
]

const NETTY_ROWS = [
  { label: 'Quiet', example: 'quiet', phrases: ['quiet', 'be quiet'] },
  { label: 'Talk to me', example: 'talk to me', phrases: ['talk to me', 'resume chatter'] },
  { label: 'Jump on my mark', example: 'jump on my mark', phrases: ['jump on my mark', 'engage quantum on my mark'] },
  { label: 'Drop gear on my mark', example: 'drop gear on my mark', phrases: ['drop gear on my mark', 'gear down on my mark'] },
  { label: 'Mark / Go', example: 'mark', phrases: ['mark', 'go', 'execute', 'do it', 'now'] },
  { label: 'Cancel mark', example: 'cancel', phrases: ['cancel', 'stand down', 'belay that', 'abort'] }
]

export function CommandReference({
  onTest
}: {
  onTest: (phrase: string) => void
}) {
  const [query, setQuery] = useState('')
  const rows = useMemo(() => {
    const catalog = COMMAND_CATALOG.map((spec) => ({ label: spec.label, example: spec.phrases[0], phrases: spec.phrases }))
    const extra = POWER_ROWS.map((row) => ({ ...row, phrases: [row.example] }))
    const all = [...NETTY_ROWS, ...extra, ...catalog]
    const needle = query.trim().toLowerCase()
    if (!needle) return all
    return all.filter((row) => `${row.label} ${row.phrases.join(' ')}`.toLowerCase().includes(needle))
  }, [query])

  return (
    <section className="panel settings">
      <h2>Voice Commands Reference</h2>
      <p className="help">Natural aliases work. Say the wake keyphrase first when using the microphone.</p>
      <label>
        Search commands
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="gear, power, docking, shields" />
      </label>
      <div className="command-ref">
        {rows.map((row) => (
          <div key={row.label} className="command-ref-row">
            <div>
              <b>{row.label}</b>
              <p className="help">{row.phrases.join(' · ')}</p>
            </div>
            <button onClick={() => onTest(row.example)}>Test</button>
          </div>
        ))}
      </div>
    </section>
  )
}
