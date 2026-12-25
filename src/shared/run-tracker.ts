export interface RunTrackerState {
  scu: number
  rmc: number
  cm: number
  payout: number
  notes: string
}

export const EMPTY_RUN: RunTrackerState = { scu: 0, rmc: 0, cm: 0, payout: 0, notes: '' }

export function bumpRun(state: RunTrackerState, field: keyof Omit<RunTrackerState, 'notes'>, delta: number): RunTrackerState {
  return { ...state, [field]: Math.max(0, state[field] + delta) }
}

export function parseRun(raw: string | null): RunTrackerState {
  if (!raw) return { ...EMPTY_RUN }
  try {
    const parsed = JSON.parse(raw) as Partial<RunTrackerState>
    return {
      scu: Number(parsed.scu) || 0,
      rmc: Number(parsed.rmc) || 0,
      cm: Number(parsed.cm) || 0,
      payout: Number(parsed.payout) || 0,
      notes: typeof parsed.notes === 'string' ? parsed.notes : ''
    }
  } catch {
    return { ...EMPTY_RUN }
  }
}
