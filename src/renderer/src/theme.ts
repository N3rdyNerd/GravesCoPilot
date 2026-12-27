import type { ThemeId } from '../../shared/types'
import { isThemeId } from '../../shared/themes'

export function applyAppearance(theme: ThemeId | undefined, reducedMotion: boolean | undefined): void {
  const root = document.documentElement
  root.dataset.theme = isThemeId(theme) ? theme : 'graves'
  root.dataset.motion = reducedMotion ? 'reduce' : 'full'
}
