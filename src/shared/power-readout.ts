import type { PowerAllocation } from './power'

export function powerReadout(input: {
  allocationLive: boolean
  allocation: PowerAllocation | null
  pendingLabel: string | null
}): { weapons: number | null; shields: number | null; engines: number | null; status: string | null } {
  if (input.allocationLive && input.allocation) {
    return {
      weapons: input.allocation.weapons,
      shields: input.allocation.shields,
      engines: input.allocation.engines,
      status: null
    }
  }
  return {
    weapons: null,
    shields: null,
    engines: null,
    status: input.pendingLabel ? `Sent: ${input.pendingLabel} (unconfirmed)` : null
  }
}
