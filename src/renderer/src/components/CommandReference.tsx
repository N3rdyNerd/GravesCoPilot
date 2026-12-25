import { useMemo, useState } from 'react'
import { COMMAND_CATALOG } from '../../../shared/copilot/commands'

const POWER_ROWS = [
  { label: 'Half power to shields', example: 'half power to shields' },
  { label: 'Give remaining power to engines', example: 'give remaining power to engines' },
  { label: 'Reset power levels', example: 'reset power levels' },
  { label: 'Power up the ship', example: 'power up the ship' }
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
    const all = [...extra, ...catalog]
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
