import type { LayoutBook, LayoutItem, SeatContext } from './types'

const pilot: LayoutItem[] = [
  { i: 'shields', x: 0, y: 0, w: 3, h: 8, minW: 2, minH: 6 },
  { i: 'hull', x: 3, y: 0, w: 3, h: 8, minW: 2, minH: 6 },
  { i: 'fuel', x: 6, y: 0, w: 3, h: 8, minW: 2, minH: 6 },
  { i: 'flight', x: 9, y: 0, w: 3, h: 8, minW: 2, minH: 7 },
  { i: 'quantum', x: 0, y: 8, w: 3, h: 8, minW: 3, minH: 5 },
  { i: 'netty-orb', x: 3, y: 8, w: 6, h: 8, minW: 3, minH: 6 },
  { i: 'weapons', x: 9, y: 8, w: 3, h: 8, minW: 3, minH: 5 },
  { i: 'power', x: 0, y: 16, w: 4, h: 10, minW: 3, minH: 8 },
  { i: 'actions', x: 4, y: 16, w: 8, h: 10, minW: 4, minH: 5 },
  { i: 'vitals', x: 0, y: 26, w: 6, h: 7, minW: 3, minH: 5 },
  { i: 'debug', x: 6, y: 26, w: 6, h: 7, minW: 3, minH: 5 },
  { i: 'crimestat', x: 0, y: 33, w: 6, h: 8, minW: 3, minH: 5 },
  { i: 'contract', x: 6, y: 33, w: 6, h: 9, minW: 3, minH: 6 },
  { i: 'itinerary', x: 0, y: 42, w: 12, h: 12, minW: 4, minH: 8 }
]

const turret: LayoutItem[] = [
  { i: 'weapons', x: 0, y: 0, w: 4, h: 8, minW: 3, minH: 5 },
  { i: 'netty-orb', x: 4, y: 0, w: 4, h: 8, minW: 3, minH: 6 },
  { i: 'shields', x: 8, y: 0, w: 4, h: 8, minW: 3, minH: 5 },
  { i: 'hull', x: 0, y: 8, w: 4, h: 7, minW: 3, minH: 5 },
  { i: 'vitals', x: 4, y: 8, w: 4, h: 7, minW: 3, minH: 5 },
  { i: 'actions', x: 8, y: 8, w: 4, h: 7, minW: 3, minH: 5 },
  { i: 'crimestat', x: 0, y: 15, w: 6, h: 7, minW: 3, minH: 5 },
  { i: 'contract', x: 6, y: 15, w: 6, h: 7, minW: 3, minH: 5 }
]

const onFoot: LayoutItem[] = [
  { i: 'vitals', x: 0, y: 0, w: 4, h: 10, minW: 3, minH: 6 },
  { i: 'netty-orb', x: 4, y: 0, w: 4, h: 10, minW: 3, minH: 6 },
  { i: 'debug', x: 8, y: 0, w: 4, h: 10, minW: 3, minH: 6 },
  { i: 'crimestat', x: 0, y: 10, w: 6, h: 7, minW: 3, minH: 5 },
  { i: 'contract', x: 6, y: 10, w: 6, h: 7, minW: 3, minH: 5 },
  { i: 'actions', x: 0, y: 17, w: 12, h: 6, minW: 3, minH: 4 }
]

export const MODULE_CATALOG: Array<{ id: string; title: string }> = [
  { id: 'netty-orb', title: 'NETTY CORE' },
  { id: 'shields', title: 'Shield Faces' },
  { id: 'hull', title: 'Hull & Warnings' },
  { id: 'fuel', title: 'Fuel Reserves' },
  { id: 'flight', title: 'Flight Instruments' },
  { id: 'quantum', title: 'Quantum Drive' },
  { id: 'weapons', title: 'Weapons & Countermeasures' },
  { id: 'vitals', title: 'Player Vitals & Status' },
  { id: 'power', title: 'Power Management' },
  { id: 'actions', title: 'Ship Systems' },
  { id: 'debug', title: 'Performance / System Readout' },
  { id: 'crimestat', title: 'CrimeStat Tracker' },
  { id: 'contract', title: 'Contract Tracker' },
  { id: 'itinerary', title: 'Co-Pilot Itinerary' }
]

const TRACKER_MODULES = ['power', 'crimestat', 'contract', 'itinerary']

export const DEFAULT_LAYOUTS: LayoutBook = {
  version: 1,
  name: 'O.R.B.I.T. CoPilot',
  layouts: {
    pilot,
    turret,
    'on-foot': onFoot,
    menu: onFoot
  }
}

export function cloneLayouts(book: LayoutBook = DEFAULT_LAYOUTS): LayoutBook {
  return JSON.parse(JSON.stringify(book)) as LayoutBook
}

export function layoutFor(book: LayoutBook, context: SeatContext): LayoutItem[] {
  return book.layouts[context] ?? book.layouts.pilot
}

export function ensureTrackerModules(book: LayoutBook): LayoutBook {
  const next = cloneLayouts(book)
  for (const context of Object.keys(next.layouts) as SeatContext[]) {
    const layout = next.layouts[context]
    let y = layout.reduce((max, item) => Math.max(max, item.y + item.h), 0)
    placePowerPanel(layout, context)
    for (const id of TRACKER_MODULES) {
      if (layout.some((item) => item.i === id)) continue
      if (id === 'power') {
        const actions = layout.find((item) => item.i === 'actions')
        if (context === 'pilot' && actions) {
          layout.push({ i: 'power', x: actions.x, y: actions.y, w: Math.max(actions.w, 4), h: 10, minW: 3, minH: 8 })
          actions.x = 0
          actions.w = 12
          actions.y = actions.y + 10
        } else {
          layout.push({ i: 'power', x: 0, y, w: 6, h: 8, minW: 3, minH: 6 })
          y += 8
        }
        continue
      }
      if (id === 'itinerary') {
        layout.push({ i: id, x: 0, y, w: 12, h: 12, minW: 4, minH: 8 })
        y += 12
        continue
      }
      layout.push({ i: id, x: id === 'crimestat' ? 0 : 6, y, w: 6, h: id === 'contract' ? 9 : 8, minW: 3, minH: 5 })
      if (id === 'contract') y += 9
    }
    ensureNettyBay(next, context)
  }
  return next
}

export function ensureNettyBay(book: LayoutBook, context: SeatContext): void {
  const layout = book.layouts[context]
  if (!layout.some((item) => item.i === 'netty-orb')) {
    book.layouts[context] = cloneLayouts(DEFAULT_LAYOUTS).layouts[context]
    return
  }
  reflowOverlaps(layout)
}

function overlaps(a: LayoutItem, b: LayoutItem): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function reflowOverlaps(layout: LayoutItem[]): void {
  const bay = layout.find((item) => item.i === 'netty-orb')
  if (!bay) return
  const others = layout.filter((item) => item.i !== 'netty-orb').sort((a, b) => a.y - b.y || a.x - b.x)
  for (const item of others) {
    if (overlaps(item, bay)) item.y = bay.y + bay.h
  }
  for (let pass = 0; pass < layout.length; pass += 1) {
    const sorted = [...layout].sort((a, b) => a.y - b.y || a.x - b.x)
    let moved = false
    for (let i = 0; i < sorted.length; i += 1) {
      for (let j = 0; j < i; j += 1) {
        if (!overlaps(sorted[i], sorted[j])) continue
        sorted[i].y = sorted[j].y + sorted[j].h
        moved = true
      }
    }
    if (!moved) break
  }
}

function placePowerPanel(layout: LayoutItem[], context: SeatContext): void {
  if (context !== 'pilot') return
  const power = layout.find((item) => item.i === 'power')
  const actions = layout.find((item) => item.i === 'actions')
  if (!power || !actions) return
  power.h = Math.max(power.h, 10)
  if (layout.some((item) => item.i === 'netty-orb')) return
  if (power.y <= actions.y && power.x >= 6) return
  power.x = 8
  power.y = Math.min(actions.y, 8)
  power.w = 4
  actions.x = 0
  actions.w = 12
  actions.y = power.y + power.h
}

export function parseLayoutBook(raw: unknown): LayoutBook {
  if (!raw || typeof raw !== 'object') throw new Error('Layout JSON must be an object')
  const book = raw as Partial<LayoutBook>
  if (book.version !== 1 || !book.layouts) throw new Error('Unsupported layout file')
  return ensureTrackerModules({
    version: 1,
    name: typeof book.name === 'string' ? book.name : 'Imported layout',
    layouts: {
      pilot: book.layouts.pilot ?? DEFAULT_LAYOUTS.layouts.pilot,
      turret: book.layouts.turret ?? DEFAULT_LAYOUTS.layouts.turret,
      'on-foot': book.layouts['on-foot'] ?? DEFAULT_LAYOUTS.layouts['on-foot'],
      menu: book.layouts.menu ?? DEFAULT_LAYOUTS.layouts.menu
    }
  })
}
