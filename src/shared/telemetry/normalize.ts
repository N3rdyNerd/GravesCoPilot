import type {
  AnnunciatorView,
  CopilotState,
  DebugState,
  FlightState,
  FuelState,
  GaugeReading,
  QuantumState,
  SeatContext,
  ShieldState,
  VehicleIdentity,
  ContractState,
  VitalsState,
  WeaponStateView,
  PowerState
} from '../types'
import { BALANCED_POWER } from '../power'
import { normalizeLocomotion, normalizeMasterMode, normalizeOperatorMode, rawMasterModeValue } from '../master-mode'

const SPACE_ALT = 1_000_000
const ABS_ZERO = -273

type Rec = Record<string, unknown>

function rec(value: unknown): Rec | null {
  return value && typeof value === 'object' ? (value as Rec) : null
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function bool(value: unknown): boolean | null {
  return typeof value === 'boolean' ? value : null
}

function enumName(value: unknown): string | null {
  if (typeof value === 'string' && value.length > 0) return stripEnum(value)
  if (typeof value === 'number') return String(value)
  return null
}

function stripEnum(value: string): string {
  const parts = value.split('_')
  if (parts.length <= 2) return value
  // VEHICLE_MASTER_MODE_SCM -> SCM, ACTOR_CREW_ROLE_PILOT -> PILOT
  const markers = ['STATE', 'MODE', 'ROLE', 'TYPE', 'LEVEL']
  for (let i = parts.length - 2; i >= 1; i--) {
    if (markers.includes(parts[i])) return parts.slice(i + 1).join('_')
  }
  return parts[parts.length - 1]
}

function gauge(value: unknown): GaugeReading {
  const g = rec(value)
  if (!g) return { current: null, max: null, ratio: null }
  const current = num(g.current)
  const max = num(g.max)
  const ratio = current !== null && max !== null && max > 0 ? current / max : current
  return { current, max, ratio }
}

function ratio01(value: unknown): number | null {
  const n = num(value)
  if (n === null) return null
  return Math.max(0, Math.min(1, n))
}

function altitude(value: unknown): number | null {
  const n = num(value)
  if (n === null) return null
  if (!Number.isFinite(n) || Math.abs(n) >= SPACE_ALT) return null
  return n
}

function temperature(value: unknown): number | null {
  const n = num(value)
  if (n === null || n <= ABS_ZERO) return null
  return n
}

function locationHierarchy(value: unknown): string[] {
  const loc = rec(value)
  if (!loc) return []
  const hierarchy = Array.isArray(loc.hierarchy) ? loc.hierarchy : []
  return hierarchy
    .map((entry) => {
      const item = rec(entry)
      return item ? str(item.displayName) ?? str(item.display_name) ?? str(item.id) : null
    })
    .filter((name): name is string => Boolean(name))
}

function locationName(value: unknown): string | null {
  const names = locationHierarchy(value)
  return names.length ? names[names.length - 1] : null
}

function detectContext(frame: Rec): SeatContext {
  const game = rec(frame.game)
  const gameState = enumName(game?.state)
  if (gameState === 'FRONT_END' || gameState === 'LOADING') return 'menu'

  if (rec(frame.turret)) return 'turret'

  const actor = rec(frame.actor)
  const actorState = rec(actor?.state)
  const role = enumName(actorState?.crewRole ?? actorState?.crew_role)
  const operator = normalizeOperatorMode(enumName(actorState?.operatorMode ?? actorState?.operator_mode) ?? actorState?.operatorMode ?? actorState?.operator_mode)
  const locomotion = normalizeLocomotion(enumName(actorState?.locomotion) ?? actorState?.locomotion)

  if (role === 'GUNNER' || operator === 'TURRET') return 'turret'
  if (rec(frame.vehicle) || role === 'PILOT' || locomotion === 'SEATED') return 'pilot'
  if (locomotion === 'EVA' || locomotion === 'ON_FOOT' || actor) return 'on-foot'
  return 'menu'
}

function shieldsOf(vehicleState: Rec | null, previous: ShieldState | null): ShieldState | null {
  const shields = rec(vehicleState?.shields)
  if (!shields) return null
  const faces = Array.isArray(shields.faces)
    ? shields.faces.map((face) => ratio01(face) ?? 0)
    : []
  const level = ratio01(shields.level)
  let hitFace: number | null = null
  if (previous && previous.faces.length === faces.length) {
    let worstDrop = 0
    faces.forEach((face, index) => {
      const drop = (previous.faces[index] ?? 0) - face
      if (drop > worstDrop && drop > 0.01) {
        worstDrop = drop
        hitFace = index
      }
    })
  }
  return { level, faces, hitFace }
}

function fuelOf(instruments: Rec | null): FuelState | null {
  if (!instruments) return null
  return {
    hydrogen: ratio01(instruments.hydrogenFuel ?? instruments.hydrogen_fuel),
    quantum: ratio01(instruments.quantumFuel ?? instruments.quantum_fuel)
  }
}

function flightOf(vehicleState: Rec | null): FlightState | null {
  const flight = rec(vehicleState?.flight)
  if (!flight && !vehicleState) return null
  const instruments = rec(flight?.instruments)
  const state = rec(flight?.state)
  const boost = rec(instruments?.boost)
  const gMeter = rec(instruments?.gMeter ?? instruments?.g_meter)
  const doors = rec(vehicleState?.doors)
  const masterRaw = vehicleState?.masterMode ?? vehicleState?.master_mode
  const master = rec(masterRaw)
  const masterModeValue = master ? (master.mode ?? master.masterMode ?? master.master_mode) : masterRaw
  return {
    speed: num(instruments?.speed),
    altitude: altitude(instruments?.altitude),
    radarAltitude: altitude(instruments?.radarAltitude ?? instruments?.radar_altitude),
    verticalSpeed: num(instruments?.verticalSpeedIndicator ?? instruments?.vertical_speed_indicator),
    heading: num(instruments?.heading),
    boostEngaged: Boolean(boost?.engaged),
    boostReserves: ratio01(boost?.reserves),
    gCurrent: num(gMeter?.current),
    gPeak: num(gMeter?.max),
    landed: bool(state?.isLanded ?? state?.is_landed),
    gear: enumName(state?.gear),
    vtol: enumName(state?.vtol),
    lights: bool(vehicleState?.lightsEnabled ?? vehicleState?.lights_enabled),
    doorsOpen: enumName(doors?.openState ?? doors?.open_state),
    doorsLocked: enumName(doors?.lockState ?? doors?.lock_state),
    masterMode: normalizeMasterMode(masterModeValue) ?? enumName(masterModeValue),
    masterModeRaw: rawMasterModeValue(masterModeValue),
    masterModeSpooled: bool(master?.spooled)
  }
}

function powerOf(vehicleState: Rec | null, previous: PowerState | null): PowerState | null {
  const power = rec(vehicleState?.power)
  if (!power && !previous) return null
  const allocation = rec(vehicleState?.powerAllocation ?? vehicleState?.power_allocation)
  return {
    powerplants: bool(power?.powerplants),
    engines: bool(power?.engines),
    weapons: bool(power?.weapons),
    shields: bool(power?.shieldGenerators ?? power?.shield_generators),
    coolers: bool(power?.coolers),
    lifeSupport: bool(power?.lifeSupport ?? power?.life_support),
    allocation: allocation
      ? {
          weapons: Number(allocation.weapons ?? 33),
          shields: Number(allocation.shields ?? 33),
          engines: Number(allocation.engines ?? 34)
        }
      : { ...BALANCED_POWER },
    allocationLive: Boolean(allocation)
  }
}

function quantumOf(vehicleState: Rec | null): QuantumState | null {
  const qt = rec(vehicleState?.quantumTravel ?? vehicleState?.quantum_travel)
  if (!qt) return null
  const dest = rec(qt.destination)
  return {
    state: enumName(qt.state),
    spoolRatio: ratio01(qt.spoolRatio ?? qt.spool_ratio),
    calibrationRatio: ratio01(qt.calibrationRatio ?? qt.calibration_ratio),
    destination: dest ? str(dest.displayName) ?? str(dest.display_name) ?? str(dest.id) : null,
    etaSeconds: num(qt.etaSeconds ?? qt.eta_seconds),
    remainingDistanceM: num(qt.remainingDistanceM ?? qt.remaining_distance_m)
  }
}

function weaponsOf(frame: Rec): WeaponStateView | null {
  const weapons = rec(frame.weapons)
  if (!weapons) return null
  const list = Array.isArray(weapons.weapons) ? weapons.weapons : []
  const cms = Array.isArray(weapons.countermeasures) ? weapons.countermeasures : []
  return {
    presetIndex: num(weapons.presetIndex ?? weapons.preset_index),
    presetName: str(weapons.presetName ?? weapons.preset_name),
    weapons: list.map((entry) => {
      const w = rec(entry) ?? {}
      return {
        name: str(w.name) ?? 'Weapon',
        powered: Boolean(w.isPowered ?? w.is_powered),
        ready: Boolean(w.readyToFire ?? w.ready_to_fire),
        inPreset: Boolean(w.containedInPreset ?? w.contained_in_preset)
      }
    }),
    countermeasures: cms.map((entry) => {
      const c = rec(entry) ?? {}
      return {
        type: enumName(c.type) ?? 'UNKNOWN',
        amount: num(c.amount) ?? 0
      }
    })
  }
}

const ANNUNCIATORS: Array<[string, string]> = [
  ['pwr', 'PWR'],
  ['wpn', 'WPN'],
  ['thr', 'THR'],
  ['shld', 'SHLD'],
  ['cool', 'COOL'],
  ['qdrv', 'QDRV'],
  ['radr', 'RADR'],
  ['prox', 'PROX'],
  ['hit', 'HIT'],
  ['misl', 'MISL']
]

function severityOf(state: string | null): AnnunciatorView['severity'] {
  if (!state || state === 'OFF' || state === 'UNSPECIFIED') return 'off'
  if (state === 'NOMINAL') return 'nominal'
  if (state.startsWith('MINOR')) return 'caution'
  return 'warning'
}

function annunciatorsOf(vehicleState: Rec | null): AnnunciatorView[] {
  const panel = rec(vehicleState?.annunciators)
  if (!panel) return []
  return ANNUNCIATORS.map(([id, label]) => {
    const state = enumName(panel[id]) ?? 'UNSPECIFIED'
    return { id, label, state, severity: severityOf(state) }
  })
}

function warningsOf(state: CopilotState): string[] {
  const warnings: string[] = []
  const shield = state.shields?.level
  const navOrJump = state.flight?.masterMode === 'NAVIGATION' || state.quantum?.state === 'TRAVELING' || state.quantum?.state === 'ALIGNING'
  if (!navOrJump && shield !== null && shield !== undefined && shield <= 0.01) warnings.push('Shields down')
  if (state.fuel?.hydrogen !== null && state.fuel?.hydrogen !== undefined && state.fuel.hydrogen <= 0.25) {
    warnings.push('Low hydrogen')
  }
  if (state.fuel?.quantum !== null && state.fuel?.quantum !== undefined && state.fuel.quantum <= 0.25) {
    warnings.push('Low quantum fuel')
  }
  if (state.vehicle?.hull !== null && state.vehicle?.hull !== undefined && state.vehicle.hull <= 0.5) {
    warnings.push('Hull damage')
  }
  for (const light of state.annunciators) {
    if (light.severity === 'warning') warnings.push(`${light.label} warning`)
    if (light.id === 'cool' && light.severity !== 'off' && light.severity !== 'nominal') {
      warnings.push('Overheat')
    }
  }
  if (state.annunciators.some((light) => light.id !== 'prox' && (light.severity === 'warning' || light.severity === 'caution'))) {
    warnings.push('Master caution')
  }
  return [...new Set(warnings)]
}

function vitalsOf(frame: Rec): VitalsState | null {
  const actor = rec(frame.actor)
  if (!actor) return null
  const vitals = rec(actor.vitals)
  const state = rec(actor.state)
  const env = rec(actor.environment)
  return {
    health: gauge(vitals?.health),
    oxygen: gauge(vitals?.oxygen),
    hunger: gauge(vitals?.hunger),
    thirst: gauge(vitals?.thirst),
    bodyTemp: gauge(vitals?.bodyTemperature ?? vitals?.body_temperature),
    heartRate: num(vitals?.heartRate ?? vitals?.heart_rate),
    gravity: num(vitals?.gravity),
    pressure: num(vitals?.pressure),
    radiation: num(env?.ambientRadiationRate ?? env?.ambient_radiation_rate),
    externalTemp: temperature(env?.externalTemperature ?? env?.external_temperature),
    breathable: bool(env?.breathableAtmosphere ?? env?.breathable_atmosphere),
    uec: num(state?.uecBalance ?? state?.uec_balance),
    // Proto3 omits a zero CrimeStat, and the schema says 0 means none.
    crimeStat: state ? (num(state.crimeStat ?? state.crime_stat) ?? 0) : null,
    location: locationName(state?.location),
    locationHierarchy: locationHierarchy(state?.location),
    jurisdiction: jurisdictionName(state?.location),
    locomotion: normalizeLocomotion(enumName(state?.locomotion) ?? state?.locomotion),
    operatorMode: normalizeOperatorMode(enumName(state?.operatorMode ?? state?.operator_mode) ?? state?.operatorMode ?? state?.operator_mode),
    playerName: str(state?.playerName ?? state?.player_name)
  }
}

function jurisdictionName(value: unknown): string | null {
  const loc = rec(value)
  const jurisdiction = rec(loc?.jurisdiction)
  if (!jurisdiction) return null
  return str(jurisdiction.displayName) ?? str(jurisdiction.display_name) ?? str(jurisdiction.id)
}

function contractOf(frame: Rec, previous?: CopilotState | null): ContractState | null {
  const actorState = rec(rec(frame.actor)?.state)
  if (!actorState) return previous?.contract ?? null
  const tracked = rec(actorState.trackedContract ?? actorState.tracked_contract)
  if (!tracked) {
    return {
      tracked: false,
      revision: null,
      contractId: null,
      title: null,
      giverName: null,
      objective: null,
      objectivesCompleted: null,
      objectivesTotal: null,
      endsAtUnixMs: null
    }
  }
  const details = rec(tracked.details) ?? null
  const previousDetails = previous?.contract?.tracked ? previous.contract : null
  const objective = rec(details?.currentObjective ?? details?.current_objective)
  return {
    tracked: true,
    revision: num(tracked.revision) ?? previousDetails?.revision ?? null,
    contractId: str(details?.contractId ?? details?.contract_id) ?? previousDetails?.contractId ?? null,
    title: str(details?.title) ?? previousDetails?.title ?? null,
    giverName: str(details?.giverName ?? details?.giver_name) ?? previousDetails?.giverName ?? null,
    objective: str(objective?.text) ?? previousDetails?.objective ?? null,
    objectivesCompleted: num(details?.objectivesCompleted ?? details?.objectives_completed) ?? previousDetails?.objectivesCompleted ?? null,
    objectivesTotal: num(details?.objectivesTotal ?? details?.objectives_total) ?? previousDetails?.objectivesTotal ?? null,
    endsAtUnixMs: num(details?.endsAtUnixMs ?? details?.ends_at_unix_ms) ?? previousDetails?.endsAtUnixMs ?? null
  }
}

function debugOf(frame: Rec): DebugState | null {
  const debug = rec(rec(frame.game)?.debug)
  if (!debug) return null
  const vram = rec(debug.vram)
  const network = rec(debug.network)
  return {
    fps: num(debug.fps),
    frameTimeMs: num(debug.frameTimeMs ?? debug.frame_time_ms),
    mainThreadMs: num(debug.mainThreadMs ?? debug.main_thread_ms),
    renderThreadMs: num(debug.renderThreadMs ?? debug.render_thread_ms),
    gpuMs: num(debug.gpuMs ?? debug.gpu_ms),
    vramUsedMb: num(vram?.usedMb ?? vram?.used_mb),
    vramBudgetMb: num(vram?.budgetMb ?? vram?.budget_mb),
    pingMs: num(network?.pingMs ?? network?.ping_ms),
    packetLossPercent: num(network?.packetLossPercent ?? network?.packet_loss_percent),
    bitsIn: num(network?.bitsPerSecondIn ?? network?.bits_per_second_in),
    bitsOut: num(network?.bitsPerSecondOut ?? network?.bits_per_second_out)
  }
}

function vehicleOf(vehicleState: Rec | null): VehicleIdentity | null {
  if (!vehicleState) return null
  return {
    name: str(vehicleState.name),
    className: str(vehicleState.className ?? vehicleState.class_name),
    manufacturer: str(vehicleState.manufacturer),
    hull: ratio01(vehicleState.health)
  }
}

export function emptyState(): CopilotState {
  return {
    sequence: 0,
    receivedAt: 0,
    context: 'menu',
    gameState: null,
    menuOpen: false,
    vehicle: null,
    shields: null,
    fuel: null,
    flight: null,
    quantum: null,
    weapons: null,
    annunciators: [],
    warnings: [],
    vitals: null,
    contract: null,
    debug: null,
    seatName: null,
    crewRole: null,
    operatorMode: null,
    locomotion: null,
    power: null
  }
}

export function normalizeFrame(raw: unknown, previous?: CopilotState | null): CopilotState {
  const frame = rec(raw) ?? {}
  const header = rec(frame.header)
  const game = rec(frame.game)
  const vehicleFrame = rec(frame.vehicle)
  const vehicleState = rec(vehicleFrame?.state)
  const actorState = rec(rec(frame.actor)?.state)
  const instruments = rec(rec(rec(vehicleState?.flight)?.instruments))

  const next: CopilotState = {
    sequence: num(header?.sequence) ?? previous?.sequence ?? 0,
    receivedAt: Date.now(),
    context: detectContext(frame),
    gameState: enumName(game?.state),
    menuOpen: Boolean(game?.menuOpen ?? game?.menu_open),
    vehicle: vehicleOf(vehicleState),
    shields: shieldsOf(vehicleState, previous?.shields ?? null),
    fuel: fuelOf(instruments),
    flight: flightOf(vehicleState),
    quantum: quantumOf(vehicleState),
    weapons: weaponsOf(frame),
    annunciators: annunciatorsOf(vehicleState),
    warnings: [],
    vitals: vitalsOf(frame),
    contract: contractOf(frame, previous),
    debug: debugOf(frame),
    seatName: str(actorState?.seatName ?? actorState?.seat_name),
    crewRole: enumName(actorState?.crewRole ?? actorState?.crew_role),
    operatorMode: normalizeOperatorMode(enumName(actorState?.operatorMode ?? actorState?.operator_mode) ?? actorState?.operatorMode ?? actorState?.operator_mode),
    locomotion: normalizeLocomotion(enumName(actorState?.locomotion) ?? actorState?.locomotion),
    power: powerOf(vehicleState, previous?.power ?? null)
  }
  next.warnings = warningsOf(next)
  return next
}

export function faceLabel(index: number, count: number): string {
  if (count <= 1) return 'Bubble'
  if (count === 2) return index === 0 ? 'Front' : 'Back'
  return ['Front', 'Back', 'Left', 'Right'][index] ?? `Face ${index + 1}`
}
