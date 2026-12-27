export const NETTY_WAKE_ALIASES = [
  'netty',
  'nettie',
  'neddy',
  'neddie',
  'natty',
  'netti',
  'netie',
  'neti',
  'nedi',
  'nanny',
  'petty',
  'betty',
  'getty',
  'natalie',
  'nettys',
  'netties',
  'nettis',
  "netty's",
  "nettie's",
  "netti's",
  'at eight',
  'that eight',
  'net e',
  'net he',
  'hey net',
  'hey nett',
  'a netty'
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

function wakeDistance(left: string, right: string): number {
  if (left === right) return 0
  const rows = left.length + 1
  const cols = right.length + 1
  const grid = Array.from({ length: rows }, () => Array<number>(cols).fill(0))
  for (let i = 0; i < rows; i += 1) grid[i][0] = i
  for (let j = 0; j < cols; j += 1) grid[0][j] = j
  for (let i = 1; i < rows; i += 1) {
    for (let j = 1; j < cols; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1
      grid[i][j] = Math.min(grid[i - 1][j] + 1, grid[i][j - 1] + 1, grid[i - 1][j - 1] + cost)
    }
  }
  return grid[left.length][right.length]
}

function fuzzyWakeToken(token: string, aliases: string[]): string | null {
  if (aliases.includes(token)) return token
  if (token.length < 4) return null
  let best: { alias: string; distance: number } | null = null
  for (const alias of aliases) {
    if (alias.includes(' ')) continue
    const distance = wakeDistance(token, alias)
    const limit = alias.length <= 4 ? 1 : 2
    if (distance <= limit && (!best || distance < best.distance)) best = { alias, distance }
  }
  return best?.alias ?? null
}

export function matchWakePrefix(utterance: string, keyphrase: string): { matched: boolean; rest: string; alias: string | null } {
  const raw = normalizeWake(utterance)
  const spoken = stripWakeLeadIn(utterance)
  const aliases = wakeAliases(keyphrase).sort((a, b) => b.length - a.length)
  for (const candidate of [raw, spoken]) {
    for (const alias of aliases) {
      if (candidate === alias) return { matched: true, rest: '', alias }
      if (candidate.startsWith(`${alias} `)) return { matched: true, rest: candidate.slice(alias.length).trim(), alias }
    }
  }
  const words = spoken.split(' ').filter(Boolean)
  for (let take = Math.min(3, words.length); take >= 1; take -= 1) {
    const head = words.slice(0, take).join(' ')
    if (aliases.includes(head)) return { matched: true, rest: words.slice(take).join(' '), alias: head }
    if (take === 1) {
      const fuzzy = fuzzyWakeToken(words[0] ?? '', aliases)
      if (fuzzy) return { matched: true, rest: words.slice(1).join(' '), alias: fuzzy }
    }
  }
  return { matched: false, rest: spoken, alias: null }
}
