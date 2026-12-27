import type { ReactNode } from 'react'

export function Icon({ name }: { name: string }) {
  return (
    <svg className="mfd-icon" viewBox="0 0 24 24" aria-hidden="true">
      {PATHS[name] ?? PATHS.dot}
    </svg>
  )
}

const PATHS: Record<string, ReactNode> = {
  dot: <circle cx="12" cy="12" r="3" />,
  power: <path d="M12 3v8M7 6.5a7 7 0 1 0 10 0" />,
  shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" />,
  fuel: <path d="M7 4h7v16H7zM14 8h3l2 3v7h-5" />,
  flight: <path d="M3 13l18-8-6 16-3-6-9-2z" />,
  heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 5.6-7 10-7 10z" />,
  oxygen: <path d="M12 4c3 4 6 6.5 6 10a6 6 0 1 1-12 0c0-3.5 3-6 6-10z" />,
  contract: <path d="M7 3h8l4 4v14H7zM15 3v4h4" />,
  systems: <path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3" />,
  feed: <path d="M4 6h16v10H8l-4 4z" />,
  gear: <path d="M4 16h16M7 16V9l5-4 5 4v7" />,
  lights: <path d="M9 18h6M12 3a6 6 0 0 1 3 11H9A6 6 0 0 1 12 3z" />,
  doors: <path d="M5 4h14v16H5zM12 4v16" />,
  lock: <path d="M7 11h10v9H7zM9 11V8a3 3 0 0 1 6 0v3" />,
  dock: <path d="M4 18h16M7 18V8h10v10M12 4v4" />,
  vtol: <path d="M12 4v10M6 10l6 6 6-6M5 20h14" />,
  nav: <path d="M12 3l3 8 8 1-6 5 2 8-7-4-7 4 2-8-6-5 8-1z" />,
  location: <path d="M12 21s7-6 7-11a7 7 0 1 0-14 0c0 5 7 11 7 11zM12 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4z" />,
  heading: <path d="M12 3v18M12 3l4 6H8z" />,
  temp: <path d="M10 14V6a2 2 0 1 1 4 0v8a4 4 0 1 1-4 0z" />,
  rad: <path d="M12 12l7-4a8 8 0 0 0-14 0zM12 12l-2 8h4z" />,
  medpen: <path d="M8 3h8v6l-3 12h-2L8 9z" />,
  suit: <path d="M12 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM7 21v-6l5-3 5 3v6" />,
  quantum: <path d="M12 3a9 9 0 1 0 0 18M12 3a9 9 0 0 1 0 18M4 12h16" />,
  mic: <path d="M12 3a3 3 0 0 1 3 3v6a3 3 0 1 1-6 0V6a3 3 0 0 1 3-3zM6 12a6 6 0 0 0 12 0M12 18v3" />,
  check: <path d="M5 12l5 5 9-10" />,
  warning: <path d="M12 3l10 18H2zM12 10v5M12 18h.01" />,
  send: <path d="M4 12h14M13 6l6 6-6 6" />
}
