import { describe, expect, it } from 'vitest'
import { defaultConfig } from '../src/shared/config'
import { THEMES, isThemeId } from '../src/shared/themes'

describe('theme settings', () => {
  it('defaults to Graves Collective with motion enabled', () => {
    const config = defaultConfig()
    expect(config.theme).toBe('graves')
    expect(config.reducedMotion).toBe(false)
  })

  it('lists the four cockpit themes', () => {
    expect(THEMES.map((theme) => theme.id)).toEqual(['graves', 'holographic', 'industrial', 'obsidian'])
    expect(isThemeId('industrial')).toBe(true)
    expect(isThemeId('drake')).toBe(false)
  })
})
