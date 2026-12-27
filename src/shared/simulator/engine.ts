import { FALLBACK_ACTIONS } from '../actions'
import type { TriggerableAction } from '../types'

export interface SimulatorControls {
  context: 'pilot' | 'turret' | 'on-foot'
  shieldHit: 'front' | 'back' | 'left' | 'right' | null
  hullDamage: boolean
  drainFuel: boolean
  quantumJump: boolean
  masterMode: 'NAVIGATION' | 'SCM' | 'STEALTH'
  masterModeSpooling: boolean
  operatorMode: 'FLIGHT' | 'COMBAT' | 'TURRET' | 'MISSILE' | 'SCANNING' | 'MINING' | 'QUANTUM_NAVIGATION' | 'REFUEL' | 'SALVAGE'
  locomotion: 'SEATED' | 'ON_FOOT' | 'EVA'
  locationName: string
  quantumDestination: string
  gearDown: boolean
  lights: boolean
  doorsOpen: boolean
  crimeStat: number
  sampleContract: boolean
  radiation: boolean
  lowOxygen: boolean
  highG: boolean
  shipPower: boolean
  enginesPower: boolean
  shieldsPower: boolean
  weaponsPower: boolean
  powerWeapons: number
  powerShields: number
  powerEngines: number
  quantumEtaSeconds: number
  quantumInterdict: boolean
  missileLock: boolean
  lowShields: boolean
}

export const DEFAULT_CONTROLS: SimulatorControls = {
  context: 'pilot',
  shieldHit: null,
  hullDamage: false,
  drainFuel: true,
  quantumJump: false,
  masterMode: 'SCM',
  masterModeSpooling: false,
  operatorMode: 'FLIGHT',
  locomotion: 'SEATED',
  locationName: 'Orison',
  quantumDestination: 'Hurston',
  gearDown: true,
  lights: true,
  doorsOpen: false,
  crimeStat: 0,
  sampleContract: true,
  radiation: false,
  lowOxygen: false,
  highG: false,
  shipPower: true,
  enginesPower: true,
  shieldsPower: true,
  weaponsPower: true,
  powerWeapons: 33,
  powerShields: 33,
  powerEngines: 34,
  quantumEtaSeconds: 360,
  quantumInterdict: false,
  missileLock: false,
  lowShields: false
}

interface SimShip {
  shields: number[]
  hull: number
  hydrogen: number
  quantumFuel: number
  speed: number
  altitude: number
  spool: number
  calibration: number
  eta: number
  qtState: 'IDLE' | 'ALIGNING' | 'TRAVELING' | 'COOLDOWN'
  travelingFor: number
}

export class SimulatorEngine {
  controls: SimulatorControls = { ...DEFAULT_CONTROLS }
  sequence = 0
  private interdictHold = -1
  private ship: SimShip = {
    shields: [1, 1, 1, 1],
    hull: 1,
    hydrogen: 0.92,
    quantumFuel: 0.81,
    speed: 0,
    altitude: 42,
    spool: 0,
    calibration: 0,
    eta: 0,
    qtState: 'IDLE',
    travelingFor: 0
  }

  setControls(patch: Partial<SimulatorControls>): void {
    this.controls = { ...this.controls, ...patch }
    if (patch.shieldHit) this.applyHit(patch.shieldHit)
    if (patch.lowShields) this.ship.shields = this.ship.shields.map(() => 0.18)
    if (patch.quantumJump === true) this.beginJump()
    if (patch.quantumJump === false && this.ship.qtState !== 'IDLE') this.resetQuantum()
    if (patch.quantumEtaSeconds !== undefined && this.ship.qtState === 'TRAVELING') {
      this.ship.eta = Math.max(0, patch.quantumEtaSeconds)
    }
    if (patch.quantumInterdict) {
      this.ship.qtState = 'TRAVELING'
      this.ship.eta = Math.max(20, this.controls.quantumEtaSeconds)
      this.controls.quantumJump = true
      this.interdictHold = 0
      this.controls.quantumInterdict = false
    }
  }

  applyAction(actionName: string): void {
    if (actionName === 'v_toggle_landing_system') this.controls.gearDown = !this.controls.gearDown
    if (actionName === 'v_lights') this.controls.lights = !this.controls.lights
    if (actionName === 'v_toggle_all_doors') this.controls.doorsOpen = !this.controls.doorsOpen
    if (actionName === 'v_master_mode_set_scm') this.controls.masterMode = 'SCM'
    if (actionName === 'v_master_mode_set_stealth') this.controls.masterMode = 'STEALTH'
    if (actionName === 'v_master_mode_set_nav') this.controls.masterMode = 'NAVIGATION'
    if (actionName === 'v_master_mode_cycle') {
      this.controls.masterMode = this.controls.masterMode === 'NAVIGATION' ? 'SCM' : 'NAVIGATION'
    }
    if (actionName === 'v_operator_mode_cycle_forward') {
      const order = ['FLIGHT', 'COMBAT', 'SCANNING', 'MINING', 'SALVAGE', 'QUANTUM_NAVIGATION'] as const
      const index = order.indexOf(this.controls.operatorMode as (typeof order)[number])
      this.controls.operatorMode = order[(index + 1) % order.length]
    }
    if (actionName === 'v_power_toggle') this.controls.shipPower = !this.controls.shipPower
    if (actionName === 'v_power_toggle_thrusters') this.controls.enginesPower = !this.controls.enginesPower
    if (actionName === 'v_power_toggle_shields') this.controls.shieldsPower = !this.controls.shieldsPower
    if (actionName === 'v_power_toggle_weapons') this.controls.weaponsPower = !this.controls.weaponsPower
    if (actionName === 'v_power_preset_weapons_max') this.setAllocation(100, 0, 0)
    if (actionName === 'v_power_preset_shields_max') this.setAllocation(0, 100, 0)
    if (actionName === 'v_power_preset_engines_max') this.setAllocation(0, 0, 100)
    if (actionName === 'v_power_preset_shields_half') this.setAllocation(25, 50, 25)
    if (actionName === 'v_power_reset') this.setAllocation(33, 33, 34)
    if (actionName === 'v_quantum_spool' || actionName === 'v_quantum_engage') {
      this.controls.quantumJump = true
      this.beginJump()
    }
    if (actionName === 'v_quantum_abort') {
      this.controls.quantumJump = false
      this.resetQuantum()
    }
  }

  setAllocation(weapons: number, shields: number, engines: number): void {
    this.controls.powerWeapons = weapons
    this.controls.powerShields = shields
    this.controls.powerEngines = engines
  }

  listActions(): TriggerableAction[] {
    return FALLBACK_ACTIONS
  }

  tick(dtSeconds = 0.05): Record<string, unknown> {
    this.sequence += 1
    this.step(dtSeconds)
    const now = Date.now()
    const onFoot = this.controls.context === 'on-foot'
    const turret = this.controls.context === 'turret'
    const inShip = !onFoot

    const frame: Record<string, unknown> = {
      header: { sequence: this.sequence, gameTimeUnixMs: now },
      game: {
        state: 'GAME_STATE_IN_GAME',
        menuOpen: false,
        gameMode: 'SC_Default',
        debug: {
          fps: 58 + Math.sin(this.sequence / 20) * 4,
          frameTimeMs: 17.2,
          mainThreadMs: 8.1,
          renderThreadMs: 6.4,
          gpuMs: 11.8,
          vram: { usedMb: 6120, budgetMb: 10240 },
          network: { pingMs: 42, packetLossPercent: 0.1, bitsPerSecondIn: 180000, bitsPerSecondOut: 42000 },
          universeTimeUnixMs: now,
          shardName: 'SIM-1'
        }
      },
      actor: {
        vitals: {
          health: { current: this.controls.hullDamage ? 72 : 100, max: 100 },
          oxygen: { current: this.controls.lowOxygen ? 0.18 : 0.97, max: 1 },
          hunger: { current: 81, max: 100 },
          thirst: { current: 76, max: 100 },
          bodyTemperature: { current: 36.7, max: 42 },
          heartRate: this.controls.highG ? 128 : 78,
          gravity: this.controls.highG ? 12.4 : onFoot ? 1 : 1.2,
          pressure: 1,
          intoxicationLevel: 0
        },
        state: {
          locomotion:
            this.controls.locomotion === 'EVA'
              ? 'ACTOR_LOCOMOTION_STATE_EVA'
              : onFoot || this.controls.locomotion === 'ON_FOOT'
                ? 'ACTOR_LOCOMOTION_STATE_ON_FOOT'
                : 'ACTOR_LOCOMOTION_STATE_SEATED',
          crewRole: onFoot ? 'ACTOR_CREW_ROLE_UNSPECIFIED' : turret ? 'ACTOR_CREW_ROLE_GUNNER' : 'ACTOR_CREW_ROLE_PILOT',
          seatName: onFoot ? '' : turret ? 'Gunner Seat' : 'Pilot Seat',
          uecBalance: 1250430,
          operatorMode: `ACTOR_OPERATOR_MODE_${turret ? 'TURRET' : this.controls.operatorMode}`,
          location: {
            hierarchy: [
              { id: 'stanton', displayName: 'Stanton' },
              { id: this.controls.locationName.toLowerCase().replace(/\s+/g, '-'), displayName: this.controls.locationName }
            ],
            jurisdiction: { id: 'stanton', displayName: 'Stanton' },
            armisticeZone: this.ship.altitude < 80
          },
          trackedContract: this.controls.sampleContract
            ? {
                revision: 1,
                details: {
                  contractId: 'haul-orison-hurston',
                  title: 'Direct Medium Cargo Haul',
                  giverName: 'Covalex Shipping',
                  currentObjective: { text: 'Deliver 3/6 boxes to Hurston' },
                  objectivesCompleted: 1,
                  objectivesTotal: 3,
                  endsAtUnixMs: Date.now() + 42 * 60 * 1000
                }
              }
            : undefined,
          crimeStat: this.controls.crimeStat,
          playerName: 'Graves'
        },
        environment: {
          externalTemperature: this.controls.radiation ? 48 : 21,
          ambientRadiationRate: this.controls.radiation ? 0.72 : 0.04,
          breathableAtmosphere: !this.controls.lowOxygen
        }
      }
    }

    if (turret) frame.turret = { lightAmplification: false }

    if (inShip) {
      const shieldLevel = this.ship.shields.reduce((sum, face) => sum + face, 0) / this.ship.shields.length
      frame.vehicle = {
        state: {
          name: 'Graves Collective Test Hull',
          className: 'MISC_Freelancer',
          manufacturer: 'Musashi Industrial and Starflight Concern',
          type: 'VEHICLE_TYPE_SPACESHIP',
          lightsEnabled: this.controls.lights,
          doors: {
            openState: this.controls.doorsOpen ? 'DOOR_OPEN_STATE_OPENED' : 'DOOR_OPEN_STATE_CLOSED',
            lockState: 'DOOR_LOCK_STATE_UNLOCKED'
          },
          annunciators: {
            pwr: 'ANNUNCIATOR_STATE_NOMINAL',
            wpn: 'ANNUNCIATOR_STATE_NOMINAL',
            thr: this.ship.speed > 10 ? 'ANNUNCIATOR_STATE_NOMINAL' : 'ANNUNCIATOR_STATE_OFF',
            shld: shieldLevel < 0.25 ? 'ANNUNCIATOR_STATE_MAJOR_ON' : shieldLevel < 0.5 ? 'ANNUNCIATOR_STATE_MINOR_ON' : 'ANNUNCIATOR_STATE_NOMINAL',
            cool: this.controls.hullDamage ? 'ANNUNCIATOR_STATE_MINOR_FLASHING' : 'ANNUNCIATOR_STATE_NOMINAL',
            qdrv: this.ship.qtState === 'IDLE' ? 'ANNUNCIATOR_STATE_OFF' : 'ANNUNCIATOR_STATE_NOMINAL',
            radr: 'ANNUNCIATOR_STATE_NOMINAL',
            prox: this.ship.altitude < 60 ? 'ANNUNCIATOR_STATE_MINOR_ON' : 'ANNUNCIATOR_STATE_NOMINAL',
            hit: this.controls.shieldHit ? 'ANNUNCIATOR_STATE_MAJOR_FLASHING' : 'ANNUNCIATOR_STATE_NOMINAL',
            misl: this.controls.missileLock ? 'ANNUNCIATOR_STATE_MAJOR_FLASHING' : 'ANNUNCIATOR_STATE_NOMINAL'
          },
          flight: {
            state: {
              isLanded: this.ship.altitude < 8,
              gear: this.controls.gearDown
                ? 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_DEPLOYED'
                : 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_RETRACTED',
              vtol: 'VEHICLE_COMPONENT_DEPLOYMENT_STATE_RETRACTED'
            },
            instruments: {
              speed: this.ship.speed,
              hydrogenFuel: this.ship.hydrogen,
              quantumFuel: this.ship.quantumFuel,
              gMeter: { current: this.controls.highG ? 12.4 : 1.1, max: 13.1 },
              boost: { engaged: false, output: 0, reserves: 0.88, critical: false },
              altitude: this.ship.altitude,
              radarAltitude: this.ship.altitude,
              verticalSpeedIndicator: this.controls.gearDown ? 0 : 12,
              atmosphericDensity: this.ship.altitude < 2000 ? 1.1 : 0,
              heading: 84
            }
          },
          power: {
            powerplants: this.controls.shipPower,
            engines: this.controls.enginesPower,
            weapons: this.controls.weaponsPower,
            coolers: true,
            lifeSupport: true,
            gravityGenerators: true,
            sensors: true,
            shieldGenerators: this.controls.shieldsPower,
            shieldEmitters: this.controls.shieldsPower
          },
          powerAllocation: {
            weapons: this.controls.powerWeapons,
            shields: this.controls.powerShields,
            engines: this.controls.powerEngines
          },
          shields: { level: shieldLevel, faces: [...this.ship.shields] },
          health: this.ship.hull,
          masterMode: {
            mode: `VEHICLE_MASTER_MODE_${this.controls.masterMode}`,
            spooled: !this.controls.masterModeSpooling
          },
          quantumTravel: {
            state: `QUANTUM_TRAVEL_STATE_${this.ship.qtState}`,
            spoolRatio: this.ship.spool,
            calibrationRatio: this.ship.calibration,
            destination:
              this.ship.qtState === 'IDLE'
                ? undefined
                : { id: this.controls.quantumDestination.toLowerCase(), displayName: this.controls.quantumDestination },
            etaSeconds: this.ship.qtState === 'TRAVELING' ? this.ship.eta : undefined,
            remainingDistanceM: this.ship.qtState === 'TRAVELING' ? this.ship.eta * 180000 : undefined
          }
        }
      }
      frame.weapons = {
        settings: { gimbalsLocked: false },
        presetIndex: 0,
        presetName: 'All Weapons',
        weapons: [
          { name: 'CF-227 Badger Laser Repeater', isPowered: true, readyToFire: true, containedInPreset: true },
          { name: 'CF-227 Badger Laser Repeater', isPowered: true, readyToFire: true, containedInPreset: true }
        ],
        countermeasures: [
          { type: 'COUNTERMEASURE_TYPE_DECOY', amount: 24 },
          { type: 'COUNTERMEASURE_TYPE_NOISE', amount: 8 }
        ]
      }
    }

    return frame
  }

  private step(dt: number): void {
    if (this.interdictHold >= 0) {
      this.interdictHold += 1
      if (this.interdictHold >= 2) {
        this.resetQuantum()
        this.controls.quantumJump = false
        this.interdictHold = -1
      }
    }
    if (this.controls.drainFuel && this.controls.context !== 'on-foot') {
      this.ship.hydrogen = Math.max(0, this.ship.hydrogen - dt * 0.004)
      if (this.ship.qtState === 'TRAVELING') {
        this.ship.quantumFuel = Math.max(0, this.ship.quantumFuel - dt * 0.01)
      }
    }
    if (this.controls.hullDamage) this.ship.hull = Math.max(0.2, this.ship.hull - dt * 0.01)
    else this.ship.hull = Math.min(1, this.ship.hull + dt * 0.02)

    this.ship.shields = this.ship.shields.map((face) => Math.min(1, face + dt * 0.03))

    if (this.controls.context === 'on-foot') {
      this.ship.speed = 1.4
      this.ship.altitude = 0
    } else if (this.controls.gearDown) {
      this.ship.speed = 0
      this.ship.altitude = 4
    } else {
      this.ship.speed = this.controls.masterMode === 'NAVIGATION' ? 820 : 210
      this.ship.altitude = 1800
    }

    if (this.controls.quantumJump) {
      if (this.ship.qtState === 'IDLE') this.beginJump()
      if (this.ship.qtState === 'ALIGNING') {
        this.ship.spool = Math.min(1, this.ship.spool + dt * 0.35)
        this.ship.calibration = Math.min(1, this.ship.calibration + dt * 0.28)
        if (this.ship.spool >= 1 && this.ship.calibration >= 1) {
          this.ship.qtState = 'TRAVELING'
          this.ship.eta = Math.max(12, this.controls.quantumEtaSeconds)
        }
      } else if (this.ship.qtState === 'TRAVELING') {
        this.ship.eta = Math.max(0, this.ship.eta - dt)
        this.ship.travelingFor += dt
        if (this.ship.eta <= 0) {
          this.ship.qtState = 'COOLDOWN'
          this.ship.travelingFor = 0
        }
      } else if (this.ship.qtState === 'COOLDOWN') {
        this.ship.travelingFor += dt
        if (this.ship.travelingFor > 4) this.resetQuantum()
      }
    }
  }

  private applyHit(face: NonNullable<SimulatorControls['shieldHit']>): void {
    const index = { front: 0, back: 1, left: 2, right: 3 }[face]
    this.ship.shields[index] = Math.max(0, this.ship.shields[index] - 0.35)
  }

  private beginJump(): void {
    this.ship.qtState = 'ALIGNING'
    this.ship.spool = 0
    this.ship.calibration = 0
    this.ship.eta = 0
  }

  private resetQuantum(): void {
    this.ship.qtState = 'IDLE'
    this.ship.spool = 0
    this.ship.calibration = 0
    this.ship.eta = 0
    this.ship.travelingFor = 0
  }
}
