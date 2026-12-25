export function pct(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return `${Math.round(value * 100)}%`
}

export function num(value: number | null | undefined, digits = 0, unit = ''): string {
  if (value === null || value === undefined) return '—'
  return `${value.toFixed(digits)}${unit}`
}

export function missing(reason: string): string {
  return reason
}
