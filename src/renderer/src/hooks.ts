import { useEffect, useRef, useState } from 'react'

export function useSmoothed(value: number | null | undefined, reducedMotion: boolean): number {
  const target = value ?? 0
  const [shown, setShown] = useState(target)
  const frame = useRef(0)
  const current = useRef(target)

  useEffect(() => {
    if (reducedMotion || value === null || value === undefined) {
      current.current = target
      setShown(target)
      return
    }
    const tick = () => {
      const delta = target - current.current
      if (Math.abs(delta) < 0.002) {
        current.current = target
        setShown(target)
        return
      }
      current.current += delta * 0.18
      setShown(current.current)
      frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame.current)
  }, [target, reducedMotion, value])

  return shown
}

export function usePrefersReducedMotion(flag: boolean): boolean {
  const [system, setSystem] = useState(false)
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setSystem(media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  return flag || system
}
