const FILLERS = new Set([
  'please',
  'hey',
  'can',
  'you',
  'the',
  'my',
  'ship',
  'to',
  'now',
  'a',
  'an',
  'and',
  'of',
  'for',
  'me',
  'just',
  'kindly',
  'could',
  'would',
  'will',
  'ya'
])

const CONTRACTIONS: Record<string, string> = {
  "i'm": 'i am',
  "we're": 'we are',
  "don't": 'do not',
  "can't": 'cannot',
  "it's": 'it is',
  "let's": 'let us'
}

export function expandContractions(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’']/g, "'")
    .split(/\s+/)
    .map((word) => CONTRACTIONS[word] ?? word)
    .join(' ')
}

export function tokenizeCommand(text: string): string[] {
  return expandContractions(text)
    .replace(/[^a-z0-9%\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
}

export function stripFillers(tokens: string[]): string[] {
  return tokens.filter((token) => !FILLERS.has(token))
}

export function levenshtein(left: string, right: string): number {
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

export function tokenScore(spoken: string[], phrase: string[]): number {
  if (!spoken.length || !phrase.length) return 0
  let hits = 0
  for (const word of phrase) {
    const matched = spoken.some((token) => token === word || (word.length > 3 && levenshtein(token, word) <= 1))
    if (matched) hits += 1
  }
  const coverage = hits / phrase.length
  const extra = spoken.filter((token) => !phrase.some((word) => token === word || (word.length > 3 && levenshtein(token, word) <= 1))).length
  const penalty = extra / Math.max(spoken.length, 1)
  return Math.max(0, coverage - penalty * 0.35)
}
