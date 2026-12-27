export function dash(value: string | number | null | undefined, suffix = ''): string {
  if (value === null || value === undefined || value === '') return '—'
  return `${value}${suffix}`
}

export function pct(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return `${Math.round(value * 100)}%`
}

export function meters(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  if (Math.abs(value) >= 1000) return `${(value / 1000).toFixed(1)} km`
  return `${Math.round(value)} m`
}

export function heading(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—'
  return `${Math.round(value).toString().padStart(3, '0')}°`
}

export function topWarning(warnings: string[] | undefined, hydrogen: number | null | undefined, onFoot: boolean): string {
  if (hydrogen !== null && hydrogen !== undefined && hydrogen <= 0.25) return 'HYDROGEN LOW'
  if (warnings?.length) return warnings[0].toUpperCase()
  return onFoot ? 'SUIT SYSTEMS NOMINAL' : 'ALL SYSTEMS NOMINAL'
}
