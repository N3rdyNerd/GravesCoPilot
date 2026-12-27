import type { ThemeId } from './types'

export const THEMES: Array<{ id: ThemeId; label: string; hint: string }> = [
  { id: 'graves', label: 'Graves Collective', hint: 'Obsidian glass, cyan and gold' },
  { id: 'holographic', label: 'Holographic Cyan', hint: 'Ice-blue holographic glass' },
  { id: 'industrial', label: 'Industrial Tactical', hint: 'Amber CRT and military bevels' },
  { id: 'obsidian', label: 'Sleek Obsidian', hint: 'White, gold, and soft cyan' },
  { id: 'frost', label: 'Frost', hint: 'Frosted glass, ice blue, and cyan' }
]

export function isThemeId(value: unknown): value is ThemeId {
  return value === 'graves' || value === 'holographic' || value === 'industrial' || value === 'obsidian' || value === 'frost'
}
