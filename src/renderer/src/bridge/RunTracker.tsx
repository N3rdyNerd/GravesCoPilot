import { useEffect, useState } from 'react'
import { bumpRun, parseRun, type RunTrackerState } from '../../../shared/run-tracker'

const KEY = 'orbit-run-tracker'

export function RunTracker({ kind }: { kind: 'mining' | 'salvage' | 'cargo' }) {
  const [run, setRun] = useState<RunTrackerState>(() => parseRun(typeof localStorage === 'undefined' ? null : localStorage.getItem(KEY)))
  useEffect(() => {
    localStorage.setItem(KEY, JSON.stringify(run))
  }, [run])
  const fields = kind === 'salvage' ? (['rmc', 'cm', 'payout'] as const) : kind === 'cargo' ? (['scu', 'payout'] as const) : (['scu', 'payout'] as const)
  return (
    <div className="run-tracker">
      {fields.map((field) => (
        <div key={field} className="run-row">
          <span>{field.toUpperCase()}</span>
          <button onClick={() => setRun((prev) => bumpRun(prev, field, -1))}>-</button>
          <b>{run[field]}</b>
          <button onClick={() => setRun((prev) => bumpRun(prev, field, 1))}>+</button>
        </div>
      ))}
      <textarea value={run.notes} onChange={(event) => setRun((prev) => ({ ...prev, notes: event.target.value }))} placeholder="Rock notes, target, payout" />
      <p className="help">Live SCU and laser telemetry is not published by Alpha 5 yet. This log stays on this machine.</p>
    </div>
  )
}
