export type PowerSystem = 'weapons' | 'shields' | 'engines'

export interface PowerIntent {
  kind: 'max' | 'half' | 'percent' | 'remaining' | 'balance'
  system?: PowerSystem
  percent?: number
}

export interface PowerAllocation {
  weapons: number
  shields: number
  engines: number
}

export const BALANCED_POWER: PowerAllocation = { weapons: 33, shields: 33, engines: 34 }

export function clampShare(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, Math.round(value)))
}

export function normalizeAllocation(next: PowerAllocation): PowerAllocation {
  const weapons = clampShare(next.weapons)
  const shields = clampShare(next.shields)
  const engines = clampShare(next.engines)
  const sum = weapons + shields + engines
  if (sum === 100) return { weapons, shields, engines }
  if (sum <= 0) return { ...BALANCED_POWER }
  return {
    weapons: Math.round((weapons / sum) * 100),
    shields: Math.round((shields / sum) * 100),
    engines: 100 - Math.round((weapons / sum) * 100) - Math.round((shields / sum) * 100)
  }
}

export function setShare(current: PowerAllocation, system: PowerSystem, percent: number): PowerAllocation {
  const target = clampShare(percent)
  const others = (['weapons', 'shields', 'engines'] as PowerSystem[]).filter((entry) => entry !== system)
  const remain = 100 - target
  const otherSum = current[others[0]] + current[others[1]]
  const first = otherSum > 0 ? Math.round((current[others[0]] / otherSum) * remain) : Math.round(remain / 2)
  const second = remain - first
  return normalizeAllocation({
    ...current,
    [system]: target,
    [others[0]]: first,
    [others[1]]: second
  })
}

export function giveRemaining(current: PowerAllocation, system: PowerSystem): PowerAllocation {
  const others = (['weapons', 'shields', 'engines'] as PowerSystem[]).filter((entry) => entry !== system)
  const donor = current[others[0]] <= current[others[1]] ? others[0] : others[1]
  return normalizeAllocation({
    ...current,
    [system]: current[system] + current[donor],
    [donor]: 0
  })
}

export function maxPower(system: PowerSystem): PowerAllocation {
  return setShare(BALANCED_POWER, system, 100)
}

export function halfPower(system: PowerSystem): PowerAllocation {
  return setShare(BALANCED_POWER, system, 50)
}

export function balancePower(): PowerAllocation {
  return { ...BALANCED_POWER }
}

export function pipCount(percent: number, pips = 10): number {
  return Math.round((clampShare(percent) / 100) * pips)
}
