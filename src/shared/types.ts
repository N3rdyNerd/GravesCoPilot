export type SeatContext = 'pilot' | 'turret' | 'on-foot' | 'menu'

export type LinkState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'quiet'
  | 'unauthenticated'
  | 'unavailable'
  | 'error'
  | 'simulator'

export type TriggerMode = 'keyphrase' | 'ptt' | 'both'
export type ListenMode = 'vad' | 'ptt'
export type LayoutMode = 'curated' | 'custom'
export type WhisperThreadPreset = 1 | 2 | 4
export type BridgeModeId =
  | 'ship'
  | 'nav'
  | 'scm-flight'
  | 'scm-combat'
  | 'mining'
  | 'salvage'
  | 'cargo'
  | 'on-foot'
  | 'fps-combat'
export type Verbosity = 'full' | 'critical' | 'muted'
export type ThemeId = 'graves' | 'holographic' | 'industrial' | 'obsidian' | 'frost'
export type CalloutCategory =
  | 'gLoad'
  | 'shields'
  | 'hydrogen'
  | 'quantumFuel'
  | 'quantum'
  | 'oxygen'
  | 'radiation'
  | 'temperature'
  | 'health'
  | 'contract'
  | 'chatter'
  | 'hull'
  | 'crimeStat'
  | 'locomotion'
  | 'missile'
export type VoicePhase = 'idle' | 'listening' | 'triggered' | 'speaking' | 'error' | 'starting' | 'armed' | 'summoned'
export type ChatterLevel = 'off' | 'rare' | 'normal' | 'chatty'
export type SpeechEngineId = 'whisper' | 'windows'
export type ReflexMode = 'off' | 'confirm' | 'auto'

export interface LearnedPhrase {
  id: string
  heard: string
  command: string
}

export interface ReflexRuleConfig {
  enabled: boolean
  cooldownSec: number
  threshold?: number
}

export interface ReflexSettings {
  mode: ReflexMode
  missileLock: ReflexRuleConfig
  shieldsLow: ReflexRuleConfig
  quantumInterdict: ReflexRuleConfig
  hullCritical: ReflexRuleConfig
  healthCritical: ReflexRuleConfig
}

export interface GaugeReading {
  current: number | null
  max: number | null
  ratio: number | null
}

export interface ShieldState {
  level: number | null
  faces: number[]
  hitFace: number | null
}

export interface FuelState {
  hydrogen: number | null
  quantum: number | null
}

export interface FlightState {
  speed: number | null
  altitude: number | null
  radarAltitude: number | null
  verticalSpeed: number | null
  heading: number | null
  boostEngaged: boolean
  boostReserves: number | null
  gCurrent: number | null
  gPeak: number | null
  landed: boolean | null
  gear: string | null
  vtol: string | null
  lights: boolean | null
  doorsOpen: string | null
  doorsLocked: string | null
  masterMode: string | null
  masterModeRaw: string | null
  masterModeSpooled: boolean | null
}

export interface QuantumState {
  state: string | null
  spoolRatio: number | null
  calibrationRatio: number | null
  destination: string | null
  etaSeconds: number | null
  remainingDistanceM: number | null
}

export interface WeaponStateView {
  presetIndex: number | null
  presetName: string | null
  weapons: Array<{ name: string; powered: boolean; ready: boolean; inPreset: boolean }>
  countermeasures: Array<{ type: string; amount: number }>
}

export interface AnnunciatorView {
  id: string
  label: string
  state: string
  severity: 'off' | 'nominal' | 'caution' | 'warning'
}

export interface VitalsState {
  health: GaugeReading
  oxygen: GaugeReading
  hunger: GaugeReading
  thirst: GaugeReading
  bodyTemp: GaugeReading
  heartRate: number | null
  gravity: number | null
  pressure?: number | null
  radiation: number | null
  externalTemp: number | null
  breathable: boolean | null
  uec: number | null
  crimeStat: number | null
  location: string | null
  locationHierarchy: string[]
  jurisdiction: string | null
  locomotion: string | null
  operatorMode: string | null
  playerName: string | null
}

export interface ContractState {
  tracked: boolean
  revision: number | null
  contractId: string | null
  title: string | null
  giverName: string | null
  objective: string | null
  objectivesCompleted: number | null
  objectivesTotal: number | null
  endsAtUnixMs: number | null
}

export interface DebugState {
  fps: number | null
  frameTimeMs: number | null
  mainThreadMs: number | null
  renderThreadMs: number | null
  gpuMs: number | null
  vramUsedMb: number | null
  vramBudgetMb: number | null
  pingMs: number | null
  packetLossPercent: number | null
  bitsIn: number | null
  bitsOut: number | null
}

export interface VehicleIdentity {
  name: string | null
  className: string | null
  manufacturer: string | null
  hull: number | null
}

export interface CopilotState {
  sequence: number
  receivedAt: number
  context: SeatContext
  gameState: string | null
  menuOpen: boolean
  vehicle: VehicleIdentity | null
  shields: ShieldState | null
  fuel: FuelState | null
  flight: FlightState | null
  quantum: QuantumState | null
  weapons: WeaponStateView | null
  annunciators: AnnunciatorView[]
  warnings: string[]
  vitals: VitalsState | null
  contract: ContractState | null
  debug: DebugState | null
  seatName: string | null
  crewRole: string | null
  operatorMode: string | null
  locomotion: string | null
  power: PowerState | null
}

export interface PowerState {
  powerplants: boolean | null
  engines: boolean | null
  weapons: boolean | null
  shields: boolean | null
  coolers: boolean | null
  lifeSupport?: boolean | null
  allocation: { weapons: number; shields: number; engines: number }
  allocationLive: boolean
  pendingLabel?: string | null
}

export interface TriggerableAction {
  actionName: string
  category: string
  holdable: boolean
}

export interface ConnectionStatus {
  link: LinkState
  host: string
  port: number
  message: string
  hint: string | null
  framesPerSecond: number
  lastFrameAt: number | null
  simulator: boolean
}

export interface LayoutItem {
  i: string
  x: number
  y: number
  w: number
  h: number
  minW?: number
  minH?: number
}

export interface LayoutBook {
  version: 1
  name: string
  layouts: Record<SeatContext, LayoutItem[]>
}

export interface AppConfig {
  host: string
  port: number
  passphrase: string
  simulator: boolean
  overlayHotkey: string
  pttHotkey: string
  overlayLocked: boolean
  overlayVisible: boolean
  pinLayout: boolean
  pinnedContext: SeatContext
  layouts: LayoutBook
  keyphrase: string
  triggerMode: TriggerMode
  verbosity: Verbosity
  ttsVoice: string
  audioSinkId: string
  calloutsEnabled: boolean
  callouts: CalloutFlags
  thresholds: CalloutThresholds
  theme: ThemeId
  reducedMotion: boolean
  autoSwitchMode: boolean
  manualMode: string
  ttsRate: number
  ttsPitch: number
  ttsVolume: number
  commsFilter: boolean
  soundPackPath: string
  soundPackEnabled: boolean
  ttsFallback: boolean
  soundPackOverrides: Record<string, string>
  voiceAttackPath: string
  voiceAttackEnabled: boolean
  voiceAttackCommands: Record<string, string>
  itinerary: Itinerary
  chatter: ChatterLevel
  chatterMuted: boolean
  markTimeoutSec: number
  wakeMigratedToNetty: boolean
  speechEngine: SpeechEngineId
  learnedPhrases: LearnedPhrase[]
  reflex: ReflexSettings
  micDeviceId: string
  vadThreshold: number
  layoutMode: LayoutMode
  bridgeMode: BridgeModeId
  whisperThreads: WhisperThreadPreset
  listenMode: ListenMode
  commandWithoutWake: boolean
  powerKeybinds: import('./keybinds').PowerKeybinds
}

export interface ItineraryStop {
  id: string
  name: string
  done: boolean
}

export interface Itinerary {
  name: string
  stops: ItineraryStop[]
  activeIndex: number
}

export interface CalloutFlags {
  gLoad: boolean
  shields: boolean
  hydrogen: boolean
  quantumFuel: boolean
  quantum: boolean
  oxygen: boolean
  radiation: boolean
  temperature: boolean
  health: boolean
  contract: boolean
  chatter: boolean
  hull: boolean
  crimeStat: boolean
  locomotion: boolean
  missile: boolean
}

export interface CalloutThresholds {
  shieldWarn: number
  shieldCritical: number
  hydrogenWarn: number
  hydrogenCritical: number
  quantumWarn: number
  quantumCritical: number
  oxygenWarn: number
  gWarn: number
  gCooldownMs: number
  gSustainMs: number
  radiationWarn: number
  tempLow: number
  tempHigh: number
  arrivingSoonSeconds: number
  cooldownMs: number
}

export interface CalloutEvent {
  id: string
  text: string
  critical: boolean
}

export interface ParsedCommand {
  kind: 'action' | 'query' | 'unknown' | 'arm' | 'companion'
  phrase: string
  actionName?: string
  query?: StatusQuery
  desired?: 'on' | 'off' | 'toggle'
  label?: string
  soundEvent?: string
  power?: import('./power').PowerIntent
  companion?: 'quiet' | 'chatter_resume' | 'wake'
  armedCommand?: ParsedCommand
  bridgeMode?: BridgeModeId
  suggestion?: string
}

export type StatusQuery =
  | 'status'
  | 'fuel'
  | 'shields'
  | 'crimestat'
  | 'vitals'
  | 'quantum'
  | 'location'
  | 'contract'
  | 'itinerary'

export interface VoiceHeard {
  text: string
  source: 'speech' | 'typed' | 'ptt'
}

export const DEFAULT_CALLOUTS: CalloutFlags = {
  gLoad: true,
  shields: true,
  hydrogen: true,
  quantumFuel: true,
  quantum: true,
  oxygen: true,
  radiation: true,
  temperature: true,
  health: true,
  contract: true,
  chatter: true,
  hull: true,
  crimeStat: true,
  locomotion: true,
  missile: true
}

export const DEFAULT_THRESHOLDS: CalloutThresholds = {
  shieldWarn: 0.5,
  shieldCritical: 0.25,
  hydrogenWarn: 0.25,
  hydrogenCritical: 0.1,
  quantumWarn: 0.25,
  quantumCritical: 0.1,
  oxygenWarn: 0.25,
  gWarn: 10,
  gCooldownMs: 45000,
  gSustainMs: 1500,
  radiationWarn: 0.4,
  tempLow: 5,
  tempHigh: 40,
  arrivingSoonSeconds: 15,
  cooldownMs: 30000
}
