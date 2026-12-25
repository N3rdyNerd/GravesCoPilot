# Agents

O.R.B.I.T. CoPilot is an Electron + React + TypeScript desktop app. Read
`README.md` before changing telemetry, layouts, or voice commands.

- Keep the Telemetry Service, Co-Pilot Voice Provider, and Layout/State Store
  as separate modules.
- Vendor CIG `.proto` files unmodified under `proto/`.
- A missing telemetry field is explained, never shown as a fake zero.
- Run `npm run typecheck`, `npm test`, and `npm run build` before you claim
  the tree is green.
