import { describe, expect, it } from 'vitest'
import { defaultConfig } from '../src/shared/config'
import { THEMES, isThemeId } from '../src/shared/themes'

describe('theme settings', () => {
  it('defaults to Graves Collective with motion enabled', () => {
    const config = defaultConfig()
    expect(config.theme).toBe('graves')
    expect(config.reducedMotion).toBe(false)
  })

  it('lists the five cockpit themes including Frost', () => {
    expect(THEMES.map((theme) => theme.id)).toEqual(['graves', 'holographic', 'industrial', 'obsidian', 'frost'])
    expect(isThemeId('industrial')).toBe(true)
    expect(isThemeId('frost')).toBe(true)
    expect(isThemeId('drake')).toBe(false)
  })
})
