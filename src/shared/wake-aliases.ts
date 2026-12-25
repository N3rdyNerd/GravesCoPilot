export const NETTY_WAKE_ALIASES = [
  'netty',
  'nettie',
  'neddy',
  'neddie',
  'natty',
  'netti',
  'netie',
  'neti',
  'nettys',
  'netties',
  'nettis',
  "netty's",
  "nettie's",
  "netti's",
  'at eight',
  'that eight',
  'net e'
] as const

function normalizeWake(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function wakeAliases(keyphrase: string): string[] {
  const wake = normalizeWake(keyphrase)
  if (!wake) return []
  if (wake === 'netty') return [...NETTY_WAKE_ALIASES]
  return [wake]
}

const WAKE_LEAD_INS = ['okay', 'ok', 'hey', 'yo', 'alright', 'uh', 'um', 'please', 'well']

export function stripWakeLeadIn(text: string): string {
  let spoken = normalizeWake(text)
  let changed = true
  while (changed) {
    changed = false
    for (const lead of WAKE_LEAD_INS) {
      if (spoken === lead) return ''
      if (spoken.startsWith(`${lead} `)) {
        spoken = spoken.slice(lead.length).trim()
        changed = true
      }
    }
  }
  return spoken
}

export function matchWakePrefix(utterance: string, keyphrase: string): { matched: boolean; rest: string; alias: string | null } {
  const spoken = stripWakeLeadIn(utterance)
  const aliases = wakeAliases(keyphrase).sort((a, b) => b.length - a.length)
  for (const alias of aliases) {
    if (spoken === alias) return { matched: true, rest: '', alias }
    if (spoken.startsWith(`${alias} `)) return { matched: true, rest: spoken.slice(alias.length).trim(), alias }
  }
  return { matched: false, rest: spoken, alias: null }
}
