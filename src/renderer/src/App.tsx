import { useEffect, useMemo, useRef, useState } from 'react'
import GridLayout, { WidthProvider, type Layout } from 'react-grid-layout'
import 'react-grid-layout/css/styles.css'
import 'react-resizable/css/styles.css'
import { MODULE_CATALOG, ensureTrackerModules, layoutFor } from '../../shared/layouts'
import { THEMES } from '../../shared/themes'
import type { AppConfig, CalloutFlags, ConnectionStatus, CopilotState, SeatContext, ThemeId, TriggerableAction, VoicePhase } from '../../shared/types'
import { calloutCategory } from '../../shared/copilot/callouts'
import type { SimulatorControls } from '../../shared/simulator/engine'
import {
  ActionsModule,
  DebugModule,
  FlightModule,
  FuelModule,
  HullModule,
  QuantumModule,
  ShieldsModule,
  VitalsModule,
  WeaponsModule,
  CrimeStatModule,
  ContractModule,
  hazardActive
} from './modules/Modules'
import { ItineraryModule } from './modules/ItineraryModule'
import { VoiceOrb } from './components/VoiceOrb'
import { SoundPackPanel } from './components/SoundPackPanel'
import { CommandReference } from './components/CommandReference'
import { EventLogPanel } from './components/EventLogPanel'
import type { EventLogEntry } from '../../shared/event-log'
import { PowerModule } from './modules/PowerModule'
import { shouldSpeakTts } from '../../shared/audio-policy'
import { applyAppearance } from './theme'
import { APP_EXPANSION, APP_NAME, APP_ORG } from '../../shared/branding'
import { usePrefersReducedMotion } from './hooks'
import { deriveMode } from '../../shared/modes'
import { arriveIfMatched, courseMismatch, sampleItinerary } from '../../shared/itinerary'
import { playEvent, soundEventForCallout, speakLine } from './audio'
import { voicePriorityFor } from '../../shared/audio-channel'
import { WhisperMic } from './whisper-mic'
import { COMMAND_CATALOG } from '../../shared/copilot/commands'
import type { BridgeModeId, LayoutMode, LearnedPhrase, ListenMode, ReflexSettings, SpeechEngineId, WhisperThreadPreset } from '../../shared/types'
import { decideBridgeMode } from '../../shared/bridge'
import { CuratedBridge } from './bridge/CuratedBridge'
import { HelmetVisor } from './bridge/HelmetVisor'
import { dash, heading, meters } from './bridge/dash'
import { Icon } from './bridge/icons'
import { isGroundBridge } from '../../shared/bridge'
import type { UpdaterStatus } from '../../shared/updater'

const Grid = WidthProvider(GridLayout)

export function App() {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [state, setState] = useState<CopilotState | null>(null)
  const [status, setStatus] = useState<ConnectionStatus | null>(null)
  const [actions, setActions] = useState<TriggerableAction[]>([])
  const [sim, setSim] = useState<SimulatorControls | null>(null)
  const [panel, setPanel] = useState<'cockpit' | 'settings' | 'simulator' | 'commands' | 'logs'>('cockpit')
  const [eventLog, setEventLog] = useState<EventLogEntry[]>([])
  const [speechStatus, setSpeechStatus] = useState<{ state: string; message: string } | null>(null)
  const [mark, setMark] = useState<{ armed: boolean; label: string | null; remainingMs: number }>({ armed: false, label: null, remainingMs: 0 })
  const [nettyStatus, setNettyStatus] = useState<{ present: boolean; filledSlots: number; clipCount: number; name: string | null } | null>(null)
  const [command, setCommand] = useState('')
  const [log, setLog] = useState<string[]>([])
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [sinks, setSinks] = useState<MediaDeviceInfo[]>([])
  const [editing, setEditing] = useState(false)
  const [voicePhase, setVoicePhase] = useState<VoicePhase>('listening')
  const [soundMatches, setSoundMatches] = useState<Record<string, string[]>>({})
  const reducedMotion = usePrefersReducedMotion(Boolean(config?.reducedMotion))
  const lastArrival = useRef('')
  const lastMismatch = useRef('')
  const whisperMic = useRef(new WhisperMic())
  const [whisperStatus, setWhisperStatus] = useState<{ ready: boolean; downloading: boolean; progress: number; message: string } | null>(null)
  const [micLevel, setMicLevel] = useState(0)
  const [micDevices, setMicDevices] = useState<MediaDeviceInfo[]>([])
  const [whisperTest, setWhisperTest] = useState('')
  const [updaterStatus, setUpdaterStatus] = useState<UpdaterStatus | null>(null)
  const [pttHeld, setPttHeld] = useState(false)

  useEffect(() => {
    void window.graves.getConfig().then((next) => {
      const migrated = { ...next, layouts: ensureTrackerModules(next.layouts) }
      setConfig(migrated)
      applyAppearance(migrated.theme, migrated.reducedMotion)
      if (JSON.stringify(migrated.layouts) !== JSON.stringify(next.layouts)) void window.graves.updateConfig({ layouts: migrated.layouts })
    })
    void window.graves.getSnapshot().then((snap) => {
      setState(snap.state)
      setStatus(snap.status)
      setActions(snap.actions)
    })
    void window.graves.getSimulator().then(setSim)
    const offs = [
      window.graves.onState(setState),
      window.graves.onStatus(setStatus),
      window.graves.onActions(setActions),
      window.graves.onSpeak((payload) => {
        const text = typeof payload === 'string' ? payload : payload.text
        const soundEvent = typeof payload === 'string' ? 'ack_generic' : payload.soundEvent ?? 'ack_generic'
        setVoicePhase('speaking')
        void window.graves.getConfig().then(async (latest) => {
          const matches = latest.soundPackPath ? (await window.graves.scanSoundPack()).matches : {}
          window.speechSynthesis.cancel()
          const played = await playEvent(soundEvent, latest, matches, voicePriorityFor(soundEvent))
          if (played.dropped) void window.graves.addEventLog('audio', `${soundEvent} dropped: Netty already speaking`)
          else if (played.played) void window.graves.addEventLog('audio', `${soundEvent} clip ${played.clip}`)
          else if (shouldSpeakTts(played.played, latest)) {
            void window.graves.addEventLog('audio', `${soundEvent} TTS "${text}"`)
            await speakLine(text, latest, voicePriorityFor(soundEvent))
          } else void window.graves.addEventLog('audio', `${soundEvent} skipped: no clip & TTS fallback off`)
          setVoicePhase(await idlePhase(latest.triggerMode))
        })
      }),
      window.graves.onCallout((event) => {
        setLog((prev) => [`⚠ ${event.text}`, ...prev].slice(0, 12))
        void window.graves.getConfig().then(async (latest) => {
          const matches = latest.soundPackPath ? (await window.graves.scanSoundPack()).matches : {}
          window.speechSynthesis.cancel()
          const slot = soundEventForCallout(event.id)
          const played = await playEvent(slot, latest, matches, voicePriorityFor(slot, event.critical))
          if (played.dropped) void window.graves.addEventLog('audio', `${event.id} → ${slot} dropped: Netty already speaking`)
          else if (played.played) void window.graves.addEventLog('audio', `${event.id} → ${slot} clip ${played.clip}`)
          else if (shouldSpeakTts(played.played, latest)) {
            void window.graves.addEventLog('audio', `${event.id} → ${slot} TTS "${event.text}"`)
            await speakLine(event.text, latest, voicePriorityFor(slot, event.critical))
          } else void window.graves.addEventLog('audio', `${event.id} → ${slot} skipped: no clip & TTS fallback off`)
          setVoicePhase(await idlePhase(latest.triggerMode))
        })
      }),
      window.graves.onConfig((next) => {
        setConfig({ ...next, layouts: ensureTrackerModules(next.layouts) })
        applyAppearance(next.theme, next.reducedMotion)
        void window.graves.getWhisperListen().then((listening) => {
          if (!listening) return
          whisperMic.current.stop()
          void syncWhisperMic(true, whisperMic.current, async () => next, setMicLevel)
        })
      }),
      window.graves.onVoicePhase(setVoicePhase),
      window.graves.onMark((next) => {
        setMark({ armed: next.armed, label: next.label, remainingMs: next.timeoutMs ?? 0 })
        setVoicePhase(next.armed ? 'armed' : 'listening')
      }),
      window.graves.onEventLog(setEventLog),
      window.graves.onSpeechStatus((status) => {
        setSpeechStatus(status)
        if (status.state === 'error') setVoicePhase('error')
        if (status.state === 'starting') setVoicePhase('starting')
        if (status.state === 'listening') setVoicePhase('listening')
      }),
      window.graves.onWhisperStatus(setWhisperStatus),
      window.graves.onWhisperListen((listening) => {
        void syncWhisperMic(listening, whisperMic.current, () => window.graves.getConfig(), setMicLevel)
      }),
      window.graves.onUpdaterStatus(setUpdaterStatus),
      window.graves.onPtt((down) => {
        pttIsDown = down
        setPttHeld(down)
      })
    ]
    const loadVoices = () => setVoices(window.speechSynthesis.getVoices())
    loadVoices()
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices)
    void navigator.mediaDevices?.enumerateDevices?.().then((devices) => {
      setSinks(devices.filter((device) => device.kind === 'audiooutput'))
      setMicDevices(devices.filter((device) => device.kind === 'audioinput'))
    })
    void window.graves.scanSoundPack().then((result) => setSoundMatches(result.matches))
    void window.graves.getEventLog().then(setEventLog)
    void window.graves.getWhisperStatus().then(setWhisperStatus)
    void window.graves.ensureWhisper().then(setWhisperStatus)
    void window.graves.getWhisperListen().then((listening) => {
      void syncWhisperMic(listening, whisperMic.current, () => window.graves.getConfig(), setMicLevel)
    })
    void window.graves.getSpeechStatus().then((status) => {
      setSpeechStatus(status)
      if (status.state === 'error') setVoicePhase('error')
      if (status.state === 'listening') setVoicePhase('listening')
    })
    void window.graves.getNettyStatus().then(setNettyStatus)
    void window.graves.getMarkState().then(setMark)
    void window.graves.getUpdaterStatus().then(setUpdaterStatus)
    return () => {
      offs.forEach((off) => off())
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices)
    }
  }, [])

  const context: SeatContext = config?.autoSwitchMode
    ? (state?.context ?? 'pilot')
    : config?.pinLayout
      ? config.pinnedContext
      : (state?.context ?? 'pilot')
  const layout = useMemo(() => (config ? layoutFor(config.layouts, context === 'menu' ? 'on-foot' : context) : []), [config, context])
  const mode = config?.autoSwitchMode ? deriveMode(state) : (config?.manualMode ?? 'scm')
  const spooling = state?.flight?.masterModeSpooled === false

  useEffect(() => {
    if (!mark.armed) return
    const timer = window.setInterval(() => {
      setMark((prev) => ({ ...prev, remainingMs: Math.max(0, prev.remainingMs - 250) }))
    }, 250)
    return () => window.clearInterval(timer)
  }, [mark.armed])

  useEffect(() => {
    if (!config || !state) return
    const arrived = arriveIfMatched(state, config.itinerary)
    if (arrived.announcement && lastArrival.current !== arrived.announcement) {
      lastArrival.current = arrived.announcement
      void window.graves.updateConfig({ itinerary: arrived.itinerary }).then(setConfig)
      void playEvent('itinerary_arrived', config, soundMatches).then(async (played) => {
        if (!played.played && !played.dropped) await speakLine(arrived.announcement!, config)
      })
      setLog((prev) => [arrived.announcement!, ...prev].slice(0, 12))
    }
    if (courseMismatch(state, config.itinerary)) {
      const key = `${state.quantum?.destination}|${config.itinerary.activeIndex}`
      setLog((prev) => (prev[0]?.includes('Course mismatch') ? prev : [`Course mismatch: ${state.quantum?.destination}`, ...prev].slice(0, 12)))
      if (lastMismatch.current !== key) {
        lastMismatch.current = key
        void playEvent('itinerary_mismatch', config, soundMatches).then(async (played) => {
          if (!played.played && !played.dropped && config.ttsFallback) {
            await speakLine(`Course mismatch. Quantum destination is ${state.quantum?.destination}.`, config)
          }
        })
      }
    }
  }, [state?.vitals?.location, state?.quantum?.destination, config?.itinerary.activeIndex])

  if (!config) return <div className="boot">Starting {APP_NAME}…</div>

  const save = async (patch: Partial<AppConfig>) => {
    const next = await window.graves.updateConfig(patch)
    setConfig(next)
    applyAppearance(next.theme, next.reducedMotion)
  }

  const onLayout = async (next: Layout[]) => {
    const layouts = {
      ...config.layouts,
      layouts: {
        ...config.layouts.layouts,
        [context === 'menu' ? 'on-foot' : context]: next.map((item) => ({
          i: item.i,
          x: item.x,
          y: item.y,
          w: item.w,
          h: item.h,
          minW: item.minW,
          minH: item.minH
        }))
      }
    }
    await save({ layouts })
  }

  return (
    <div className={`app mode-${mode} ${hazardActive(state) ? 'hazard' : ''}`}>
      {spooling && !reducedMotion && <i className="mode-sweep" />}
      {(updaterStatus?.state === 'downloading' || updaterStatus?.state === 'downloaded' || updaterStatus?.state === 'available') && (
        <div className="update-banner">
          <span>
            {updaterStatus.state === 'downloaded'
              ? `Update ${updaterStatus.availableVersion ?? ''} is ready.`
              : updaterStatus.state === 'downloading'
                ? `Downloading update ${Math.round(updaterStatus.percent ?? 0)}%`
                : updaterStatus.message}
          </span>
          {updaterStatus.state === 'downloaded' && (
            <button onClick={() => void window.graves.installUpdate()}>Restart & Update</button>
          )}
        </div>
      )}
      <header className="topbar concept-top">
        <div>
          <p className="eyebrow" title={APP_EXPANSION}>{APP_ORG} · {APP_EXPANSION}</p>
          <h1>{APP_NAME}</h1>
        </div>
        <nav className="concept-tabs">
          {([
            ['ship', 'SHIP'],
            ['nav', 'NAV'],
            ['scm-flight', 'SCM'],
            ['mining', 'MINING'],
            ['salvage', 'SALVAGE'],
            ['cargo', 'CARGO'],
            ['on-foot', 'ON-FOOT']
          ] as Array<[BridgeModeId, string]>).map(([id, label]) => {
            const active = activeBridgeMode(config, state)
            const on = id === 'scm-flight' ? active === 'scm-flight' || active === 'scm-combat' : id === 'on-foot' ? active === 'on-foot' || active === 'fps-combat' : active === id
            return (
              <button
                key={id}
                className={on ? 'on' : ''}
                onClick={() => void save({ bridgeMode: id, autoSwitchMode: false, layoutMode: config.layoutMode ?? 'curated' })}
              >
                {label}
              </button>
            )
          })}
          {(activeBridgeMode(config, state) === 'scm-flight' || activeBridgeMode(config, state) === 'scm-combat') && (
            <span className="sub-toggle">
              <button className={activeBridgeMode(config, state) === 'scm-flight' ? 'on' : ''} onClick={() => void save({ bridgeMode: 'scm-flight', autoSwitchMode: false })}>FLIGHT</button>
              <button className={activeBridgeMode(config, state) === 'scm-combat' ? 'on' : ''} onClick={() => void save({ bridgeMode: 'scm-combat', autoSwitchMode: false })}>COMBAT</button>
            </span>
          )}
          {(activeBridgeMode(config, state) === 'on-foot' || activeBridgeMode(config, state) === 'fps-combat') && (
            <span className="sub-toggle">
              <button className={activeBridgeMode(config, state) === 'on-foot' ? 'on' : ''} onClick={() => void save({ bridgeMode: 'on-foot', autoSwitchMode: false })}>EXPLORE</button>
              <button className={activeBridgeMode(config, state) === 'fps-combat' ? 'on' : ''} onClick={() => void save({ bridgeMode: 'fps-combat', autoSwitchMode: false })}>FPS</button>
            </span>
          )}
          <button className={config.autoSwitchMode ? 'auto-pill on' : 'auto-pill'} onClick={() => void save({ autoSwitchMode: true })}>AUTO</button>
          <button className="gear-btn" onClick={() => setPanel('settings')} title="Settings">⚙</button>
        </nav>
        <div className={`link ${status?.link ?? 'disconnected'}`}>
          <i />
          <div>
            <b>{status?.message ?? 'Starting'}</b>
            <span>
              {' · '}
              {status?.simulator ? 'Simulator' : `${status?.host}:${status?.port}`} · {status?.framesPerSecond ?? 0} fps
            </span>
          </div>
        </div>
      </header>
      <div className="header-strip">
        <div className="header-id">
          <Icon name={isGroundBridge(activeBridgeMode(config, state)) ? 'suit' : 'flight'} />
          <div>
            <span>{isGroundBridge(activeBridgeMode(config, state)) ? 'SUIT' : 'SHIP'}</span>
            <b>{isGroundBridge(activeBridgeMode(config, state)) ? (state?.vitals ? 'SUIT CONNECTED' : '—') : dash(state?.vehicle?.name)}</b>
          </div>
          {!isGroundBridge(activeBridgeMode(config, state)) ? (
            <svg className="ship-silhouette" viewBox="0 0 220 48" aria-hidden="true">
              <path d="M8 30h42l22-14h72l24 8 36 4-20 12H58L8 30z" />
              <path d="M74 16l16-10h38l14 10" />
              <path d="M92 8h28" />
              <path d="M48 30h18" />
              <circle cx="156" cy="28" r="2.6" />
              <circle cx="168" cy="28" r="2.2" />
            </svg>
          ) : (
            <svg className="suit-mini" viewBox="0 0 36 48" aria-hidden="true">
              <ellipse cx="18" cy="8" rx="6" ry="7" />
              <path d="M10 16h16l4 12h-5l-1 16h-12l-1-16H6z" />
            </svg>
          )}
        </div>
        <div>
          <Icon name="location" />
          <div>
            <span>LOCATION</span>
            <b>{dash(state?.vitals?.location)}</b>
          </div>
        </div>
        {isGroundBridge(activeBridgeMode(config, state)) ? (
          <>
            <div>
              <Icon name="contract" />
              <div>
                <span>CONTRACT</span>
                <b>{dash(state?.contract?.title)}</b>
              </div>
            </div>
            <div>
              <Icon name="flight" />
              <div>
                <span>SHIP LINK</span>
                <b>{state?.vehicle?.name ? 'STANDBY' : '—'}</b>
              </div>
            </div>
          </>
        ) : (
          <>
            <div>
              <Icon name="nav" />
              <div>
                <span>NAV</span>
                <b>{dash(state?.quantum?.destination)} {state?.quantum?.remainingDistanceM == null ? '' : `· ${meters(state.quantum.remainingDistanceM)}`}</b>
              </div>
            </div>
            <div>
              <Icon name="heading" />
              <div>
                <span>HEADING</span>
                <b>{heading(state?.flight?.heading)}</b>
              </div>
            </div>
          </>
        )}
        <div className="header-pages">
          <button className={panel === 'cockpit' ? 'on' : ''} onClick={() => setPanel('cockpit')}>Cockpit</button>
          <button className={panel === 'simulator' ? 'on' : ''} onClick={() => setPanel('simulator')}>Simulator</button>
          <button className={panel === 'settings' ? 'on' : ''} onClick={() => setPanel('settings')}>Settings</button>
          <button className={panel === 'logs' ? 'on' : ''} onClick={() => setPanel('logs')}>Logs</button>
          <button
            className={(config.layoutMode ?? 'curated') === 'curated' ? 'on' : ''}
            onClick={() => void save({ layoutMode: (config.layoutMode ?? 'curated') === 'curated' ? 'custom' : 'curated' })}
          >
            {(config.layoutMode ?? 'curated') === 'curated' ? 'Curated' : 'Grid'}
          </button>
        </div>
      </div>
      <header className={`topbar topbar-nav ${(config.layoutMode ?? 'curated') === 'curated' && panel === 'cockpit' ? 'compact-hidden' : ''}`}>
        <nav>
          <label className="theme-switch">
            Theme
            <select value={config.theme} onChange={(event) => void save({ theme: event.target.value as ThemeId })}>
              {THEMES.map((theme) => (
                <option key={theme.id} value={theme.id}>{theme.label}</option>
              ))}
            </select>
          </label>
          <button className={panel === 'cockpit' ? 'on' : ''} onClick={() => setPanel('cockpit')}>Cockpit</button>
          <button className={panel === 'simulator' ? 'on' : ''} onClick={() => setPanel('simulator')}>Simulator</button>
          <button className={panel === 'settings' ? 'on' : ''} onClick={() => setPanel('settings')}>Settings</button>
          <button className={panel === 'commands' ? 'on' : ''} onClick={() => setPanel('commands')}>Commands</button>
          <button className={panel === 'logs' ? 'on' : ''} onClick={() => setPanel('logs')}>Logs</button>
          <button onClick={() => void window.graves.toggleOverlay()}>Overlay</button>
        </nav>
      </header>

      {status?.hint && !status.simulator && <div className="hint">{status.hint}</div>}

      {panel === 'cockpit' && (
        <>
          {(config.layoutMode ?? 'curated') === 'custom' && <div className="toolbar">
            <span>
              Layout: <b>{context}</b>
              {config.autoSwitchMode ? ' (auto mode)' : config.pinLayout ? ' (pinned)' : ' (auto)'}
            </span>
            <label>
              <input
                type="checkbox"
                checked={config.autoSwitchMode}
                onChange={(event) => void save({ autoSwitchMode: event.target.checked })}
              />{' '}
              Auto-Switch Mode
            </label>
            <label>
              <input type="checkbox" checked={editing} onChange={(event) => setEditing(event.target.checked)} /> Edit layout
            </label>
            <label>
              <input
                type="checkbox"
                checked={config.pinLayout}
                onChange={(event) => void save({ pinLayout: event.target.checked, pinnedContext: context === 'menu' ? 'pilot' : context })}
              />{' '}
              Pin layout
            </label>
            <select value={config.pinnedContext} onChange={(event) => void save({ pinnedContext: event.target.value as SeatContext, pinLayout: true })}>
              <option value="pilot">Pilot</option>
              <option value="turret">Turret</option>
              <option value="on-foot">On-Foot</option>
            </select>
            <button
              onClick={async () => {
                const json = await window.graves.exportLayouts()
                await navigator.clipboard.writeText(json)
                setLog((prev) => ['Layout JSON copied. Share it with the crew.', ...prev])
              }}
            >
              Export layout
            </button>
            <button
              onClick={async () => {
                const json = prompt('Paste O.R.B.I.T. layout JSON')
                if (!json) return
                setConfig(await window.graves.importLayouts(json))
              }}
            >
              Import layout
            </button>
            {editing &&
              MODULE_CATALOG.filter((mod) => !layout.some((item) => item.i === mod.id)).map((mod) => (
                <button
                  key={mod.id}
                  onClick={() =>
                    void onLayout([...layout, { i: mod.id, x: 0, y: 99, w: 4, h: 6, minW: 2, minH: 4 }])
                  }
                >
                  Add {mod.title}
                </button>
              ))}
          </div>}
          {(config.layoutMode ?? 'curated') === 'curated' ? (
            <div className="cockpit-stage">
            {isGroundBridge(activeBridgeMode(config, state)) ? (
              <HelmetVisor
                mode={activeBridgeMode(config, state) as 'on-foot' | 'fps-combat'}
                state={state}
                voicePhase={mark.armed ? 'armed' : voicePhase}
                keyphrase={config.keyphrase}
                markArmed={mark.armed}
                reflexMode={config.reflex?.mode ?? 'off'}
                simulator={Boolean(status?.simulator)}
                fps={state?.debug?.fps ?? status?.framesPerSecond ?? null}
                eventLog={eventLog}
                command={command}
                reducedMotion={reducedMotion}
                onCommandChange={setCommand}
                onSend={() => {
                  if (!command.trim()) return
                  void window.graves.command(command, 'typed').then((result) => {
                    setLog((prev) => [result.message, ...prev].slice(0, 12))
                    setCommand('')
                  })
                }}
                onReflex={(mode) => void save({ reflex: { ...config.reflex, mode } })}
                onTrigger={(action) => void window.graves.trigger(action)}
                onMuteCallout={(message) => muteCalloutFromMessage(message, config, save)}
              />
            ) : (
            <CuratedBridge
              mode={activeBridgeMode(config, state)}
              state={state}
              voicePhase={mark.armed ? 'armed' : voicePhase}
              keyphrase={config.keyphrase}
              markArmed={mark.armed}
              reflexMode={config.reflex?.mode ?? 'off'}
              simulator={Boolean(status?.simulator)}
              fps={state?.debug?.fps ?? status?.framesPerSecond ?? null}
              eventLog={eventLog}
              command={command}
              reducedMotion={reducedMotion}
              onCommandChange={setCommand}
              onSend={() => {
                if (!command.trim()) return
                void window.graves.command(command, 'typed').then((result) => {
                  setLog((prev) => [result.message, ...prev].slice(0, 12))
                  setCommand('')
                })
              }}
              onTrigger={(action) => void window.graves.trigger(action)}
              onCommand={(phrase) => void window.graves.command(phrase, 'typed')}
              onMuteCallout={(message) => muteCalloutFromMessage(message, config, save)}
            />
            )}
            </div>
          ) : (
          <div className="cockpit-stage">
          <Grid
            key={`${context}-${mode}`}
            className={`canvas swap ${reducedMotion ? 'reduced' : ''}`}
            cols={12}
            rowHeight={28}
            layout={layout}
            isDraggable={editing}
            isResizable={editing}
            resizeHandles={['s', 'e', 'se', 'sw', 'w']}
            onDragStop={(next) => void onLayout(next)}
            onResizeStop={(next) => void onLayout(next)}
            draggableHandle=".module-title"
          >
            {layout.map((item) => (
              <div key={item.i} className={`module ${item.i === 'netty-orb' ? 'netty-bay' : ''} ${editing ? 'editing' : ''}`}>
                <div className="module-title">
                  <span><i className="led" />{MODULE_CATALOG.find((mod) => mod.id === item.i)?.title ?? item.i}</span>
                  {editing && item.i !== 'netty-orb' && (
                    <button onClick={() => void onLayout(layout.filter((entry) => entry.i !== item.i))}>Remove</button>
                  )}
                </div>
                <div className="module-body">
                  {item.i === 'netty-orb' ? (
                    <VoiceOrb
                      phase={mark.armed ? 'armed' : voicePhase}
                      keyphrase={config.keyphrase}
                      forefront={mark.armed || voicePhase === 'speaking' || voicePhase === 'summoned' || voicePhase === 'triggered'}
                      markLabel={mark.label}
                      markRemainingMs={mark.remainingMs}
                    />
                  ) : (
                    renderModule(item.i, state, actions, reducedMotion, config, save)
                  )}
                </div>
              </div>
            ))}
          </Grid>
          </div>
          )}
        </>
      )}

      {panel === 'simulator' && sim && (
        <section className="panel sim-panel">
          <h2>Simulator / Mock Mode</h2>
          <p>Drive the same normalized state the live gRPC stream uses. No Star Citizen required.</p>
          <label className="switch">
            <input type="checkbox" checked={config.simulator} onChange={(event) => void save({ simulator: event.target.checked })} />
            Simulator Mode
          </label>
          <div className="sim-grid">
            <label>
              Context
              <select
                value={sim.context}
                onChange={(event) => void window.graves.setSimulator({ context: event.target.value as SimulatorControls['context'] }).then(setSim)}
              >
                <option value="pilot">Pilot</option>
                <option value="turret">Turret</option>
                <option value="on-foot">On-Foot</option>
              </select>
            </label>
            <label>
              Shield hit
              <select
                value={sim.shieldHit ?? ''}
                onChange={(event) =>
                  void window.graves
                    .setSimulator({ shieldHit: (event.target.value || null) as SimulatorControls['shieldHit'] })
                    .then(setSim)
                }
              >
                <option value="">None</option>
                <option value="front">Front</option>
                <option value="back">Back</option>
                <option value="left">Left</option>
                <option value="right">Right</option>
              </select>
            </label>
            <Toggle label="Hull damage" value={sim.hullDamage} onChange={(hullDamage) => void window.graves.setSimulator({ hullDamage }).then(setSim)} />
            <Toggle label="Fuel drain" value={sim.drainFuel} onChange={(drainFuel) => void window.graves.setSimulator({ drainFuel }).then(setSim)} />
            <Toggle label="Quantum jump" value={sim.quantumJump} onChange={(quantumJump) => void window.graves.setSimulator({ quantumJump }).then(setSim)} />
            <label>
              Quantum ETA {Math.round(sim.quantumEtaSeconds)}s
              <input
                type="range"
                min={12}
                max={420}
                value={sim.quantumEtaSeconds}
                onChange={(event) => void window.graves.setSimulator({ quantumEtaSeconds: Number(event.target.value) }).then(setSim)}
              />
            </label>
            <button onClick={() => void window.graves.setSimulator({ quantumInterdict: true }).then(setSim)}>Simulate interdiction</button>
            <button onClick={() => void window.graves.setSimulator({ quantumJump: true, quantumEtaSeconds: 40 }).then(() => window.graves.setSimulator({ quantumInterdict: true })).then(setSim)}>Test Quantum Interdiction</button>
            <Toggle label="Missile lock" value={sim.missileLock} onChange={(missileLock) => void window.graves.setSimulator({ missileLock }).then(setSim)} />
            <button onClick={() => void window.graves.setSimulator({ missileLock: true }).then(setSim)}>Test Missile Lock</button>
            <button onClick={() => void window.graves.setSimulator({ lowShields: true }).then(setSim)}>Test Low Shields</button>
            <Toggle label="Gear down" value={sim.gearDown} onChange={(gearDown) => void window.graves.setSimulator({ gearDown }).then(setSim)} />
            <Toggle label="Lights" value={sim.lights} onChange={(lights) => void window.graves.setSimulator({ lights }).then(setSim)} />
            <Toggle label="Doors open" value={sim.doorsOpen} onChange={(doorsOpen) => void window.graves.setSimulator({ doorsOpen }).then(setSim)} />
            <Toggle label="Low oxygen" value={sim.lowOxygen} onChange={(lowOxygen) => void window.graves.setSimulator({ lowOxygen }).then(setSim)} />
            <Toggle label="Radiation" value={sim.radiation} onChange={(radiation) => void window.graves.setSimulator({ radiation }).then(setSim)} />
            <Toggle label="High G" value={sim.highG} onChange={(highG) => void window.graves.setSimulator({ highG }).then(setSim)} />
            <label>
              Master mode
              <select
                value={sim.masterMode}
                onChange={(event) =>
                  void window.graves.setSimulator({ masterMode: event.target.value as SimulatorControls['masterMode'] }).then(setSim)
                }
              >
                <option value="SCM">SCM</option>
                <option value="NAVIGATION">NAV</option>
                <option value="STEALTH">Stealth</option>
              </select>
            </label>
            <Toggle
              label="Master mode spooling"
              value={sim.masterModeSpooling}
              onChange={(masterModeSpooling) => void window.graves.setSimulator({ masterModeSpooling }).then(setSim)}
            />
            <label>
              Operator mode
              <select
                value={sim.operatorMode}
                onChange={(event) =>
                  void window.graves.setSimulator({ operatorMode: event.target.value as SimulatorControls['operatorMode'] }).then(setSim)
                }
              >
                {['FLIGHT', 'COMBAT', 'TURRET', 'MISSILE', 'SCANNING', 'MINING', 'QUANTUM_NAVIGATION', 'REFUEL', 'SALVAGE'].map((entry) => (
                  <option key={entry} value={entry}>{entry}</option>
                ))}
              </select>
            </label>
            <label>
              Locomotion
              <select
                value={sim.locomotion}
                onChange={(event) =>
                  void window.graves.setSimulator({ locomotion: event.target.value as SimulatorControls['locomotion'] }).then(setSim)
                }
              >
                <option value="SEATED">Seated</option>
                <option value="ON_FOOT">On Foot</option>
                <option value="EVA">EVA</option>
              </select>
            </label>
            <label>
              Location
              <input
                value={sim.locationName}
                onChange={(event) => void window.graves.setSimulator({ locationName: event.target.value }).then(setSim)}
              />
            </label>
            <label>
              Quantum destination
              <input
                value={sim.quantumDestination}
                onChange={(event) => void window.graves.setSimulator({ quantumDestination: event.target.value }).then(setSim)}
              />
            </label>
            <button onClick={() => void save({ itinerary: sampleItinerary() })}>Load sample itinerary</button>
            <button
              onClick={() => {
                const next = config.itinerary.stops[config.itinerary.activeIndex]
                if (!next) return
                void window.graves.setSimulator({ locationName: next.name, quantumJump: false }).then(setSim)
              }}
            >
              Arrive at active leg
            </button>
            <button
              onClick={() =>
                void window.graves
                  .setSimulator({ quantumJump: true, quantumDestination: 'Port Tressler' })
                  .then(setSim)
              }
            >
              Test course mismatch
            </button>
            <label>
              CrimeStat
              <input
                type="range"
                min={0}
                max={5}
                value={sim.crimeStat}
                onChange={(event) => void window.graves.setSimulator({ crimeStat: Number(event.target.value) }).then(setSim)}
              />
              <span className="cs-buttons">
                {[0, 1, 2, 3, 4, 5].map((level) => (
                  <button
                    key={level}
                    className={sim.crimeStat === level ? 'on' : ''}
                    onClick={() => void window.graves.setSimulator({ crimeStat: level }).then(setSim)}
                  >
                    CS {level}
                  </button>
                ))}
              </span>
            </label>
            <Toggle
              label="Sample contract"
              value={sim.sampleContract}
              onChange={(sampleContract) => void window.graves.setSimulator({ sampleContract }).then(setSim)}
            />
          </div>
        </section>
      )}

      {panel === 'logs' && (
        <div className="panel logs-page">
          <EventLogPanel
            entries={eventLog}
            learnedPhrases={config.learnedPhrases ?? []}
            onClear={() => void window.graves.clearEventLog().then(setEventLog)}
            onTeach={(heard, mapped) => {
              const next: LearnedPhrase[] = [
                { id: `${Date.now()}`, heard: heard.toLowerCase(), command: mapped },
                ...(config.learnedPhrases ?? []).filter((entry) => entry.heard !== heard.toLowerCase())
              ]
              void save({ learnedPhrases: next })
            }}
          />
        </div>
      )}

      {panel === 'commands' && (
        <CommandReference
          onTest={(phrase) => {
            setVoicePhase('triggered')
            void window.graves.command(phrase, 'typed').then((result) => {
              setLog((prev) => [result.message, ...prev].slice(0, 12))
            })
          }}
        />
      )}

      {panel === 'settings' && (
        <section className="panel settings">
          <h2>Updates</h2>
          <p className="help">Current version {updaterStatus?.version ?? '—'}. {updaterStatus?.message ?? 'Update status unavailable.'}</p>
          <button onClick={() => void window.graves.checkForUpdates().then(setUpdaterStatus)}>Check for Updates</button>
          {updaterStatus?.state === 'downloaded' && (
            <button onClick={() => void window.graves.installUpdate()}>Restart & Update</button>
          )}

          <h2>Bridge Layout</h2>
          <label>
            Layout mode
            <select value={config.layoutMode ?? 'curated'} onChange={(event) => void save({ layoutMode: event.target.value as LayoutMode })}>
              <option value="curated">Curated Bridge</option>
              <option value="custom">Custom Grid</option>
            </select>
          </label>

          <h2>Appearance</h2>
          <label>
            Theme
            <select value={config.theme} onChange={(event) => void save({ theme: event.target.value as ThemeId })}>
              {THEMES.map((theme) => (
                <option key={theme.id} value={theme.id}>{theme.label} — {theme.hint}</option>
              ))}
            </select>
          </label>
          <label className="switch">
            <input type="checkbox" checked={config.reducedMotion} onChange={(event) => void save({ reducedMotion: event.target.checked })} />
            Reduced Motion
          </label>
          <p className="help">Themes apply to the cockpit and the compact overlay. Reduced Motion keeps the same readouts without animated gauges, pulses, or sweeps.</p>

          <h2>Connection</h2>
          <label>
            Host
            <input value={config.host} onChange={(event) => void save({ host: event.target.value })} />
          </label>
          <label>
            Port
            <input type="number" value={config.port} onChange={(event) => void save({ port: Number(event.target.value) })} />
          </label>
          <label>
            Passphrase
            <input type="password" value={config.passphrase} onChange={(event) => void save({ passphrase: event.target.value })} />
          </label>
          <p className="help">
            In Star Citizen: Options → Comms, FOIP, VR & Head Tracking → Game Telemetry = Yes. Copy Game Telemetry
            Passphrase. Turn on Game Telemetry Actions to let the co-pilot press ship controls. If the port is closed,
            the game is not running or telemetry is off.
          </p>
          <button onClick={() => void window.graves.reconnect()}>Reconnect</button>

          <h2>Speech Engine</h2>
          <label>
            Listening Mode
            <select value={config.listenMode ?? 'vad'} onChange={(event) => void save({ listenMode: event.target.value as ListenMode })}>
              <option value="vad">Open Mic (VAD)</option>
              <option value="ptt">Push-to-Talk</option>
            </select>
          </label>
          <label>
            Push-to-talk key
            <input value={config.pttHotkey} onChange={(event) => void save({ pttHotkey: event.target.value })} />
          </label>
          <p className="help">Hold the PTT key to talk. Supports F13–F24, ScrollLock, Pause, and Right Alt. {pttHeld ? 'PTT is down.' : 'PTT is up.'}</p>
          <label>
            Local Whisper CPU Threads
            <select value={config.whisperThreads ?? 2} onChange={(event) => void save({ whisperThreads: Number(event.target.value) as WhisperThreadPreset })}>
              <option value={1}>Eco (1 thread)</option>
              <option value={2}>Balanced (2 threads)</option>
              <option value={4}>Fast (4 threads)</option>
            </select>
          </label>
          <label>
            Speech Engine
            <select value={config.speechEngine ?? 'whisper'} onChange={(event) => void save({ speechEngine: event.target.value as SpeechEngineId })}>
              <option value="whisper">Local Whisper (Recommended)</option>
              <option value="windows">Windows Speech (System.Speech)</option>
            </select>
          </label>
          <p className="help">
            {whisperStatus?.message ?? 'Checking Whisper model…'}
            {config.speechEngine === 'whisper' && !whisperStatus?.ready ? ' Windows Speech is used until the local model is ready.' : ''}
          </p>
          {(whisperStatus?.downloading || (config.speechEngine === 'whisper' && !whisperStatus?.ready)) && (
            <div className="whisper-progress" aria-label="Whisper download progress">
              <i style={{ width: `${whisperStatus?.progress ?? 0}%` }} />
            </div>
          )}
          <button onClick={() => void window.graves.ensureWhisper().then(setWhisperStatus)}>Download / refresh Whisper model</button>
          <label>
            Microphone Input
            <select value={config.micDeviceId ?? ''} onChange={(event) => void save({ micDeviceId: event.target.value })}>
              <option value="">System Default</option>
              {micDevices.map((device) => (
                <option key={device.deviceId} value={device.deviceId}>{device.label || device.deviceId}</option>
              ))}
            </select>
          </label>
          <p className="help">
            Selected input: {micDevices.find((device) => device.deviceId === config.micDeviceId)?.label || 'System Default'}
          </p>
          <label>
            Mic Sensitivity / VAD Threshold {(config.vadThreshold ?? 0.006).toFixed(3)}
            <input
              type="range"
              min={0.002}
              max={0.04}
              step={0.001}
              value={config.vadThreshold ?? 0.006}
              onChange={(event) => void save({ vadThreshold: Number(event.target.value) })}
            />
          </label>
          <div className="mic-meter" aria-label="Live mic level">
            <i style={{ width: `${Math.min(100, micLevel * 400)}%` }} />
            <b style={{ left: `${Math.min(100, (config.vadThreshold ?? 0.006) * 400)}%` }} />
          </div>
          <button
            onClick={() => {
              setWhisperTest('Listening for 3 seconds…')
              void whisperMic.current.captureSeconds(3).then(async (clip) => {
                const text = await window.graves.transcribeWhisper(clip.samples, clip.sampleRate, clip.peak)
                setWhisperTest(text ? `Heard: ${text}` : 'Whisper returned no transcript.')
              }).catch((error: unknown) => {
                const message = error instanceof Error ? error.message : 'Whisper test failed'
                setWhisperTest(message)
                void window.graves.addEventLog('mic', `whisper error: ${message}`)
              })
            }}
          >
            Test mic
          </button>
          {whisperTest && <p className="help">{whisperTest}</p>}

          <h2>Co-Pilot Reflex</h2>
          <label>
            Reflex mode
            <select
              value={config.reflex?.mode ?? 'off'}
              onChange={(event) => void save({ reflex: { ...config.reflex, mode: event.target.value as ReflexSettings['mode'] } })}
            >
              <option value="off">Off</option>
              <option value="confirm">Confirm-to-Fire</option>
              <option value="auto">Full Auto</option>
            </select>
          </label>
          <p className="help">
            Confirm-to-Fire calls the threat and opens a 5-second window: say Go, Mark, or Do it with no wake word.
            Full Auto fires the ship action immediately. Enable Full Auto only if you want Netty to press controls without confirmation.
          </p>
          {([
            ['missileLock', 'Missile Lock → Deploy Countermeasures'],
            ['shieldsLow', 'Shields Below Threshold → Max Power to Shields'],
            ['quantumInterdict', 'Quantum Interdiction → Combat Mode (SCM)'],
            ['hullCritical', 'Hull Critical → Max Power to Shields + Alert'],
            ['healthCritical', 'On-Foot Health Critical → Use Medpen']
          ] as const).map(([key, label]) => (
            <div key={key} className="reflex-rule">
              <label className="switch">
                <input
                  type="checkbox"
                  checked={config.reflex[key].enabled}
                  onChange={(event) => void save({ reflex: { ...config.reflex, [key]: { ...config.reflex[key], enabled: event.target.checked } } })}
                />
                {label}
              </label>
              {typeof config.reflex[key].threshold === 'number' && (
                <label>
                  Threshold {Math.round((config.reflex[key].threshold ?? 0) * 100)}%
                  <input
                    type="range"
                    min={10}
                    max={80}
                    value={Math.round((config.reflex[key].threshold ?? 0.3) * 100)}
                    onChange={(event) => void save({ reflex: { ...config.reflex, [key]: { ...config.reflex[key], threshold: Number(event.target.value) / 100 } } })}
                  />
                </label>
              )}
              <label>
                Cooldown {config.reflex[key].cooldownSec}s
                <input
                  type="number"
                  min={3}
                  max={60}
                  value={config.reflex[key].cooldownSec}
                  onChange={(event) => void save({ reflex: { ...config.reflex, [key]: { ...config.reflex[key], cooldownSec: Number(event.target.value) } } })}
                />
              </label>
            </div>
          ))}

          <h2>Learned Phrases</h2>
          <p className="help">Taught phrases are checked before the normal command parser.</p>
          {(config.learnedPhrases ?? []).map((entry) => (
            <div key={entry.id} className="learned-row">
              <span>“{entry.heard}” → {entry.command}</span>
              <button onClick={() => void save({ learnedPhrases: config.learnedPhrases.filter((item) => item.id !== entry.id) })}>Delete</button>
            </div>
          ))}
          <LearnedPhraseAdder
            onAdd={(heard, mapped) => void save({ learnedPhrases: [{ id: `${Date.now()}`, heard: heard.toLowerCase(), command: mapped }, ...(config.learnedPhrases ?? [])] })}
          />

          <h2>Voice / Co-Pilot Audio</h2>
          <label className="switch">
            <input type="checkbox" checked={config.autoSwitchMode} onChange={(event) => void save({ autoSwitchMode: event.target.checked })} />
            Auto-Switch Mode
          </label>
          <label>
            Wake keyphrase
            <input value={config.keyphrase} onChange={(event) => void save({ keyphrase: event.target.value })} />
          </label>
          <p className="help">Say “{config.keyphrase}, landing gear up” or “{config.keyphrase}, fuel check”. Default wake phrase is Netty.</p>
          <label>
            Netty Chatter
            <select value={config.chatter} onChange={(event) => void save({ chatter: event.target.value as AppConfig['chatter'] })}>
              <option value="off">Off</option>
              <option value="rare">Rare</option>
              <option value="normal">Normal</option>
              <option value="chatty">Chatty</option>
            </select>
          </label>
          <label>
            On My Mark timeout {config.markTimeoutSec}s
            <input type="range" min={10} max={120} value={config.markTimeoutSec} onChange={(event) => void save({ markTimeoutSec: Number(event.target.value) })} />
          </label>
          <p className="help">
            Built-in Netty pack: {nettyStatus?.name ?? 'Netty (Built-in Default AI)'} · {nettyStatus?.clipCount ?? 0} clips in {nettyStatus?.filledSlots ?? 0} slots.
            Missing slots fall back to Windows TTS. Custom local / HCS packs stay optional below.
          </p>
          <label>
            Trigger mode
            <select value={config.triggerMode} onChange={(event) => void save({ triggerMode: event.target.value as AppConfig['triggerMode'] })}>
              <option value="keyphrase">Keyphrase</option>
              <option value="ptt">Push-to-Talk</option>
              <option value="both">Both</option>
            </select>
          </label>
          <Toggle
            label="Command mode without wake word"
            value={Boolean(config.commandWithoutWake)}
            onChange={(commandWithoutWake) => void save({ commandWithoutWake })}
          />
          <p className="help">Off by default. When on, a clear command such as “landing gear down” works without saying Netty. Keep this off if game or Discord audio reaches the mic.</p>
          <label>
            Push-to-talk hotkey
            <input value={config.pttHotkey} onChange={(event) => void save({ pttHotkey: event.target.value })} />
          </label>
          <label>
            Overlay hotkey
            <input value={config.overlayHotkey} onChange={(event) => void save({ overlayHotkey: event.target.value })} />
          </label>
          <label>
            Verbosity
            <select value={config.verbosity} onChange={(event) => void save({ verbosity: event.target.value as AppConfig['verbosity'] })}>
              <option value="full">Full Co-Pilot</option>
              <option value="critical">Critical Only</option>
              <option value="muted">Muted</option>
            </select>
          </label>
          <label>
            Voice Picker
            <select value={config.ttsVoice} onChange={(event) => void save({ ttsVoice: event.target.value })}>
              <option value="">System default</option>
              {voices.map((voice) => (
                <option key={voice.name} value={voice.name}>
                  {voice.name} ({voice.lang})
                </option>
              ))}
            </select>
          </label>
          <label>
            Rate {config.ttsRate.toFixed(2)}
            <input type="range" min={0.5} max={2} step={0.05} value={config.ttsRate} onChange={(event) => void save({ ttsRate: Number(event.target.value) })} />
          </label>
          <label>
            Pitch {config.ttsPitch.toFixed(2)}
            <input type="range" min={0} max={2} step={0.05} value={config.ttsPitch} onChange={(event) => void save({ ttsPitch: Number(event.target.value) })} />
          </label>
          <label>
            Volume {Math.round(config.ttsVolume * 100)}%
            <input type="range" min={0} max={1} step={0.05} value={config.ttsVolume} onChange={(event) => void save({ ttsVolume: Number(event.target.value) })} />
          </label>
          <button onClick={() => void speakLine('O.R.B.I.T. CoPilot online. Systems nominal.', config)}>Test Voice</button>
          <p className="help">Mic listener: {speechStatus?.state ?? 'unknown'} — {speechStatus?.message ?? 'No status yet.'}</p>
          <button onClick={() => void window.graves.restartSpeech().then(setSpeechStatus)}>Restart Mic Listener</button>
          <label className="switch">
            <input type="checkbox" checked={config.commsFilter} onChange={(event) => void save({ commsFilter: event.target.checked })} />
            Cockpit Comms Filter
          </label>
          <label>
            Audio output
            <select value={config.audioSinkId} onChange={(event) => void save({ audioSinkId: event.target.value })}>
              <option value="">Default device</option>
              {sinks.map((sink) => (
                <option key={sink.deviceId} value={sink.deviceId}>
                  {sink.label || sink.deviceId}
                </option>
              ))}
            </select>
          </label>
          <p className="help">Callouts use the Web Speech API. On Windows, SAPI voices appear in the list. Route them with the output picker when the browser engine supports setSinkId.</p>

          <SoundPackPanel config={config} save={save} />
          <EventLogPanel
            entries={eventLog}
            learnedPhrases={config.learnedPhrases ?? []}
            onClear={() => void window.graves.clearEventLog().then(setEventLog)}
            onTeach={(heard, mapped) => {
              const next: LearnedPhrase[] = [
                { id: `${Date.now()}`, heard: heard.toLowerCase(), command: mapped },
                ...(config.learnedPhrases ?? []).filter((entry) => entry.heard !== heard.toLowerCase())
              ]
              void save({ learnedPhrases: next })
            }}
          />

          <h2>Power keybinds</h2>
          <p className="help">Used only when the game does not list a matching power action. Test sends a hardware scan code with a short hold.</p>
          {([
            ['shieldsMax', 'Max shields'],
            ['weaponsMax', 'Max weapons'],
            ['enginesMax', 'Max engines'],
            ['reset', 'Reset power']
          ] as Array<[keyof NonNullable<AppConfig['powerKeybinds']>, string]>).map(([slot, label]) => (
            <label key={slot}>
              {label}
              <input
                value={config.powerKeybinds?.[slot] ?? ''}
                onChange={(event) => void save({ powerKeybinds: { ...config.powerKeybinds, [slot]: event.target.value } })}
                placeholder="e.g. f7"
              />
              <button type="button" onClick={() => void window.graves.testPowerKeybind(slot)}>Test keybind</button>
            </label>
          ))}

          <h2>Callouts</h2>
          <p className="help">Turn individual Netty callouts on or off. High G waits until the load stays above the threshold.</p>
          <div className="callout-toggles">
            {(
              [
                ['gLoad', 'High G-Load'],
                ['shields', 'Shields low / critical'],
                ['hydrogen', 'Hydrogen fuel'],
                ['quantumFuel', 'Quantum fuel'],
                ['quantum', 'Quantum transit / arrival'],
                ['oxygen', 'Oxygen'],
                ['radiation', 'Radiation'],
                ['temperature', 'Temperature'],
                ['health', 'Health / vitals'],
                ['contract', 'Contract updates'],
                ['chatter', 'Chatter'],
                ['hull', 'Hull'],
                ['missile', 'Missile lock']
              ] as Array<[keyof CalloutFlags, string]>
            ).map(([key, label]) => (
              <label key={key} className="switch">
                <input
                  type="checkbox"
                  checked={config.callouts?.[key] !== false}
                  onChange={(event) => void save({ callouts: { ...config.callouts, [key]: event.target.checked } })}
                />
                {label}
              </label>
            ))}
          </div>
          <h2>Thresholds</h2>
          <div className="sim-grid">
            {(
              [
                ['shieldWarn', 'Shield warn'],
                ['shieldCritical', 'Shield critical'],
                ['hydrogenWarn', 'Hydrogen warn'],
                ['quantumWarn', 'Quantum warn'],
                ['oxygenWarn', 'Oxygen warn'],
                ['gWarn', 'G-load warn']
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="number"
                  step="0.05"
                  value={config.thresholds[key]}
                  onChange={(event) => void save({ thresholds: { ...config.thresholds, [key]: Number(event.target.value) } })}
                />
              </label>
            ))}
            <label>
              G-load cooldown {Math.round((config.thresholds.gCooldownMs ?? 45000) / 1000)}s
              <input
                type="range"
                min={8}
                max={90}
                value={Math.round((config.thresholds.gCooldownMs ?? 45000) / 1000)}
                onChange={(event) => void save({ thresholds: { ...config.thresholds, gCooldownMs: Number(event.target.value) * 1000 } })}
              />
            </label>
            <label>
              G-load sustain {(config.thresholds.gSustainMs ?? 1500) / 1000}s
              <input
                type="range"
                min={0.5}
                max={4}
                step={0.1}
                value={(config.thresholds.gSustainMs ?? 1500) / 1000}
                onChange={(event) => void save({ thresholds: { ...config.thresholds, gSustainMs: Number(event.target.value) * 1000 } })}
              />
            </label>
          </div>
        </section>
      )}

      {(config.layoutMode ?? 'curated') !== 'curated' && <footer className="command-bar">
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (!command.trim()) return
            setVoicePhase('triggered')
            void window.graves.command(command, 'typed').then((result) => {
              setLog((prev) => [result.message, ...prev].slice(0, 12))
              setCommand('')
            })
          }}
        >
          <input
            value={command}
            onChange={(event) => setCommand(event.target.value)}
            placeholder={`Command Test Bar — try “${config.keyphrase}, shield status” or “${config.keyphrase}, jump on my mark”`}
          />
          <button type="submit">Send</button>
        </form>
        <div className="log">
          {(log.length ? log.slice(0, 4) : ['Co-pilot standing by.']).map((line, index) => (
            <div key={`${index}-${line}`}>{line}</div>
          ))}
        </div>
      </footer>}
    </div>
  )
}

function LearnedPhraseAdder({ onAdd }: { onAdd: (heard: string, command: string) => void }) {
  const [heard, setHeard] = useState('')
  const [mapped, setMapped] = useState(COMMAND_CATALOG[0]?.phrases[0] ?? 'shield status')
  return (
    <div className="learned-row">
      <input value={heard} onChange={(event) => setHeard(event.target.value)} placeholder="Heard phrase" />
      <select value={mapped} onChange={(event) => setMapped(event.target.value)}>
        {[...new Set(COMMAND_CATALOG.map((entry) => entry.phrases[0]))].map((phrase) => (
          <option key={phrase} value={phrase}>{phrase}</option>
        ))}
      </select>
      <button
        onClick={() => {
          if (!heard.trim()) return
          onAdd(heard.trim(), mapped)
          setHeard('')
        }}
      >
        Add
      </button>
    </div>
  )
}

function activeBridgeMode(config: AppConfig, state: CopilotState | null): BridgeModeId {
  return decideBridgeMode(state, {
    autoSwitch: config.autoSwitchMode,
    pinnedMode: config.bridgeMode,
    combatPinned: !config.autoSwitchMode && config.bridgeMode === 'scm-combat',
    fpsPinned: !config.autoSwitchMode && config.bridgeMode === 'fps-combat'
  }).mode
}

function muteCalloutFromMessage(
  message: string,
  config: AppConfig,
  save: (patch: Partial<AppConfig>) => Promise<void>
): void {
  const category =
    /G load|G-load|High G/i.test(message) ? 'gLoad'
      : /shield/i.test(message) ? 'shields'
        : /hydrogen/i.test(message) ? 'hydrogen'
          : /quantum fuel/i.test(message) ? 'quantumFuel'
            : /quantum|jump/i.test(message) ? 'quantum'
              : /oxygen/i.test(message) ? 'oxygen'
                : /radiation/i.test(message) ? 'radiation'
                  : /temperature/i.test(message) ? 'temperature'
                    : /health|hydration/i.test(message) ? 'health'
                      : /contract/i.test(message) ? 'contract'
                        : /hull/i.test(message) ? 'hull'
                          : /missile/i.test(message) ? 'missile'
                            : calloutCategory(message)
  if (!category) return
  void save({ callouts: { ...config.callouts, [category]: false } })
}

function renderModule(
  id: string,
  state: CopilotState | null,
  actions: TriggerableAction[],
  reducedMotion: boolean,
  config: AppConfig,
  save: (patch: Partial<AppConfig>) => Promise<void>
) {
  if (!state) return <p className="empty">Waiting for telemetry…</p>
  switch (id) {
    case 'shields':
      return <ShieldsModule state={state} reducedMotion={reducedMotion} />
    case 'hull':
      return <HullModule state={state} />
    case 'fuel':
      return <FuelModule state={state} />
    case 'flight':
      return <FlightModule state={state} reducedMotion={reducedMotion} />
    case 'quantum':
      return <QuantumModule state={state} reducedMotion={reducedMotion} />
    case 'weapons':
      return <WeaponsModule state={state} />
    case 'vitals':
      return <VitalsModule state={state} />
    case 'power':
      return <PowerModule state={state} />
    case 'actions':
      return <ActionsModule actions={actions} state={state} onTrigger={(name) => void window.graves.trigger(name)} />
    case 'debug':
      return <DebugModule state={state} />
    case 'crimestat':
      return <CrimeStatModule state={state} />
    case 'contract':
      return <ContractModule state={state} />
    case 'itinerary':
      return <ItineraryModule state={state} itinerary={config.itinerary} onChange={(itinerary) => void save({ itinerary })} />
    default:
      return null
  }
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="switch">
      <input type="checkbox" checked={value} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  )
}

let lastMicLevelAt = 0
let pttIsDown = false

async function syncWhisperMic(
  listening: boolean,
  mic: WhisperMic,
  readConfig: () => Promise<AppConfig>,
  onLevel: (rms: number) => void
): Promise<void> {
  if (!listening) {
    mic.stop()
    onLevel(0)
    return
  }
  const latest = await readConfig()
  try {
    await mic.start(
      (samples, sampleRate, peak) => {
        void window.graves.transcribeWhisper(samples, sampleRate, peak, pttIsDown).catch((error: unknown) => {
          void window.graves.addEventLog('mic', `whisper error: ${error instanceof Error ? error.message : 'transcription failed'}`)
        })
      },
      {
        deviceId: latest.micDeviceId || undefined,
        threshold: latest.vadThreshold,
        onLevel: (rms) => {
          const now = Date.now()
          if (now - lastMicLevelAt < 80) return
          lastMicLevelAt = now
          onLevel(rms)
        }
      }
    )
    const track = mic.activeTrackLabel()
    void window.graves.addEventLog('mic', `whisper mic open · ${track}`)
  } catch (error) {
    void window.graves.addEventLog('mic', `whisper error: ${error instanceof Error ? error.message : 'microphone unavailable'}`)
  }
}

async function idlePhase(triggerMode: AppConfig['triggerMode']): Promise<VoicePhase> {
  const status = await window.graves.getSpeechStatus()
  if (status.state === 'error') return 'error'
  if (status.state === 'starting') return 'starting'
  if (status.state === 'stopped') return 'idle'
  return triggerMode === 'ptt' ? 'idle' : 'listening'
}

