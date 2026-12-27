# O.R.B.I.T. CoPilot

**Onboard Real-time Bridge & Interface Telemetry** for Star Citizen Alpha 5.0.

O.R.B.I.T. CoPilot is a Windows desktop MFD and voice co-pilot. It reads the game's
official local gRPC Telemetry API, draws a ship-agnostic cockpit, and can press
non-combat ship controls through `TriggerGameAction`. Nothing is uploaded.

This project is unofficial and independent. It is neither endorsed nor
supported by Roberts Space Industries or Cloud Imperium Games.

## What you need

- Windows 10/11
- Star Citizen Alpha 5.0, or **Simulator Mode** if the game is not running
- Game Telemetry turned on when you want live data

## Turn on Star Citizen 5.0 telemetry

1. Launch Star Citizen and open **Options → Comms, FOIP, VR & Head Tracking**.
2. Scroll to the end of the list.
3. Set **Game Telemetry** to **Yes**.
4. Set **Game Telemetry Actions** to **Yes** if you want landing gear, lights,
   doors, power, and master-mode buttons to work.
5. Set **Game Telemetry Debug Info** to **Yes** if you want the Performance
   module (FPS, GPU, VRAM, network).
6. Click **Game Telemetry Passphrase** and paste it into O.R.B.I.T. CoPilot
   **Settings**.
7. Load into the universe. The main menu often accepts a connection and then
   sends no frames.

The service listens on `127.0.0.1:2942` by default. Every call sends:

```
authorization: Bearer <passphrase>
```

If O.R.B.I.T. CoPilot cannot connect:

| What you see | What to do |
| --- | --- |
| Nothing on the port | Start the game, or turn Simulator Mode on. |
| Unauthenticated | Paste the current passphrase. Regenerating it in-game drops the old one. |
| Connected, no frames | Leave the menu and spawn in. |
| Actions do nothing | Turn on **Game Telemetry Actions**. |

You can also enable the service in `user.cfg`:

```
server.game.telemetry.enabled = 1
server.game.telemetry.passphrase = MySecret123
server.game.telemetry.trigger.actions.enabled = 1
server.game.telemetry.debug.displayinfo = 1
```

## Simulator Mode

Turn **Simulator / Mock Mode** on from the toolbar or Settings. The mock emits
the same normalized state as the live stream, so every module, callout, and
voice command can be tested without Star Citizen:

- directional shield hits
- hull damage
- hydrogen and quantum fuel drain
- quantum spooling and jump countdown
- NAV / SCM master mode
- landing gear, lights, and doors
- on-foot vitals, oxygen, radiation, and G-load
- CrimeStat

## Themes and motion

The toolbar and Settings include a theme switcher. The choice is saved and
applied to both the cockpit and the compact overlay:

- **Graves Collective** — default obsidian glass, cyan and gold
- **Holographic Cyan** — ice-blue holographic glass
- **Industrial Tactical** — amber CRT and military bevels
- **Sleek Obsidian** — white, gold, and soft cyan
- **Frost** — frosted glass, ice blue, and cyan

**Reduced Motion** in Settings keeps the same readouts without animated
gauges, pulses, or sweeps.

## Cockpit MFD

The full window is a snap-to-grid canvas. Turn on **Edit layout** to drag,
resize, add, or remove modules.

Layouts are stored separately for **Pilot**, **Turret**, and **On-Foot**. The
app switches when telemetry context changes. **Pin layout** holds one canvas
while you edit.

**Export layout** copies JSON to the clipboard so an O.R.B.I.T. default
can be shared with the crew. **Import layout** loads that JSON back.

Starter modules:

1. Shield Faces
2. Hull & Warnings
3. Fuel Reserves
4. Flight Instruments
5. Quantum Drive
6. Weapons & Countermeasures
7. Player Vitals & Status
8. Quick Action Pad
9. Performance / System Readout
10. CrimeStat Tracker
11. Contract Tracker

When **Edit layout** is on, drag a panel by its title and resize it from the
gold corner grip or the cyan edge handles. Sizes are saved with the layout.

The Contract Tracker shows the 5.0 telemetry fields that exist: title, giver,
current objective, completed/total objectives, and timeout. Payout is not in
the schema. Simulator Mode can play a sample contract.

A missing reading is labelled. A bare zero is not used as a stand-in for "the
game did not send this".

## Compact overlay

`Ctrl+Shift+H` (configurable) toggles a borderless, transparent, always-on-top
HUD. While locked it is click-through. Unlock it to move or resize, then lock
it again for flight.

## Voice co-pilot

Callouts are local and rule-based: shields, fuel, quantum travel, G-load,
oxygen, radiation, and temperature. Each alert has a cooldown and hysteresis
so it does not chatter. Verbosity is **Full Co-Pilot**, **Critical Only**, or
**Muted**.

### Custom wake keyphrase

Pick any wake word in Settings. The default is `Netty`. Examples:

- `Netty, landing gear up`
- `Netty, gear down`
- `Netty, fuel check`
- `Netty, shield status`
- `Netty, jump on my mark`

Trigger modes:

- **Keyphrase** — hands-free, `<keyphrase> <command>`
- **Push-to-Talk** — configurable hotkey opens a short listen window
- **Both**

On Windows, recognition uses the built-in `System.Speech` engine and a closed
grammar built from your keyphrase. It works offline and needs no API keys.
The **Command Test Bar** at the bottom of the window runs the same parser on
any OS.

Ship commands go to `TriggerGameAction` (`v_toggle_landing_system`, `v_lights`,
`v_toggle_all_doors`, power, master mode, and whatever
`ListTriggerableActions` returns). Status queries speak the current telemetry
back.

TTS uses the Web Speech API / Windows voices. Pick a voice and an output
device in Settings.

## Architecture

- **Telemetry Service** — gRPC client, simulator, normalizer, reconnects
- **Co-Pilot Voice Provider** — callouts, keyphrase parser, TTS; an AI voice
  can plug in later without touching the MFD
- **Layout / State Store** — context layouts and JSON share; a LAN tablet view
  and Fleet Link can plug in for v2

Vendored schemas live in `proto/` and come from the official
[Star Citizen SDK](https://github.com/cig-oss/starcitizen-sdk). See
`proto/README.md` and `LICENSE-CIG.txt`.

## Develop

```bash
npm install
npm test
npm run typecheck
npm run build
npm run dev
```

Windows installer (on Windows, or a CI Windows runner):

```bash
npm run dist
```

That writes `dist/ORBIT-CoPilot-Setup.exe`.

## Release notes

### 0.1.0-alpha.10.2

- Quantum callouts fire once per jump. Spool, jump, long-transit, arrival, and interdiction no longer repeat when telemetry flickers, and duplicate lines stay off the cockpit feed.
- Whisper ignores silence hallucinations and very quiet clips. Netty matches common mishears, Push-to-Talk does not need the wake word, and a missing wake word on a clear command logs a hint. Settings shows the selected mic and a Test mic button.
- Shield-down callouts and the shields reflex stay quiet in NAV, during quantum spool or travel, and for five seconds after returning to SCM.
- Power presets call the current engineering assignment actions when the game lists them. The readout no longer shows a commanded split as live telemetry. If nothing changes, the log says the power command was sent but no change was detected.

### 0.1.0-alpha.10.1

- The Curated Bridge and Helmet Visor now use angled sci-fi frames, panel icons, and a larger Netty orb with rings, ticks, orbits, and a live waveform. Missing telemetry still shows a muted dash.
- Ship modes show a power triangle, shield arc gauges, fuel meters, flight hero numbers, and icon ship controls. On-Foot adds a suit silhouette, environment tiles, and a personal nav compass.
- The cockpit event feed shows clean Netty lines with timestamps. Raw Whisper errors, voice-pack paths, and master-mode diagnostics stay on the Logs view.

### 0.1.0-alpha.10

- The Curated Bridge now follows the ship: NAV, SCM, quantum travel, and getting out of the seat switch the cockpit automatically. Clicking a mode tab pins that view, and the AUTO pill returns to following the game. Each switch is written to the Event & Voice Log with the raw master-mode value.
- Voice commands accept natural phrasing. “Call for takeoff”, “request landing”, and similar ATC lines fire the docking request, and near-misses ask “Did you mean …?” instead of guessing.
- Settings can mute individual callouts. High-G warnings now wait for 10G sustained for 1.5 seconds and stay quiet for 45 seconds afterward, which stops a Stingray from being nagged by single spikes.
- Ship and On-Foot cockpits use the new frosted panel layout around the Netty orb, with a SHIP overview tab, real telemetry only, and a Frost theme. Custom Grid is unchanged.

### 0.1.0-alpha.9.3

- On-Foot and FPS Combat now open a Helmet Visor HUD with large health and oxygen readouts, contract or medpen controls, and ground-only action buttons.
- Each ship bridge mode has a short two-row switchboard. NAV gains a Netty quick-command deck, and Mining, Salvage, and Cargo get a local run tracker instead of empty telemetry boxes.

### 0.1.0-alpha.9.2

- The Curated Bridge pulls the wing panels in around a larger Netty core, so the center of the cockpit is no longer a wide empty gap.
- Sparse bridge panels now show live fuel, hull, shield, docking, location, and quantum tiles. Signals Star Citizen does not publish stay marked unread.
- The title, mode, and tab bars are shorter, and Simulator Mode is a compact header badge instead of a full-width banner.

### 0.1.0-alpha.9.1

- Curated Bridge wedges keep their titles, labels, and buttons inside the angled edges, and every sculpted panel now has a glowing bezel on all four sides.
- The left and right wing stacks hug the Netty orb symmetrically, and scrollbars use the active theme instead of the bright Windows default.

### 0.1.0-alpha.9

- The cockpit opens on a Curated Bridge: a sculpted radial layout around the Netty orb, with eight modes for NAV, SCM Flight, SCM Combat, Mining, Salvage, Cargo, On-Foot, and FPS Combat. Custom Grid stays available for manual panel layout.
- Voice commands switch those bridge modes, casual lead-ins such as “Okay” and “Hey” are ignored before the wake word, Whisper can run Eco, Balanced, or Fast thread presets, and Push-to-Talk can keep the mic closed until the bound key is held.

### 0.1.0-alpha.8.3

- Local Whisper now runs in a background process with a capped thread count, so transcription no longer spikes every CPU core or hitches the Windows cursor.
- When the wake word is Netty, Whisper spellings such as “Nettie” are accepted, including a comma right after the name.

### 0.1.0-alpha.8.2

- Local Whisper no longer sends `task` or `language` to the English-only `whisper-tiny.en` model, so Test Whisper and live listening can transcribe instead of failing immediately.
- The installed app checks GitHub for a newer pre-release, downloads it in the background, and can restart to install. After this build, later updates no longer need a manual installer.

### 0.1.0-alpha.8.1

- Local Whisper now opens the microphone after the cockpit is ready, resumes a suspended audio context, and keeps the capture node alive through a muted output so speech is actually recorded.
- Headset-level speech is detected with a lower default threshold, a live mic meter, a microphone picker, and a 3-second Whisper test. Capture length, empty transcripts, and Whisper errors are written to the Event & Voice Log.

### 0.1.0-alpha.8

- Local Whisper can listen offline. Settings chooses Local Whisper or Windows Speech. The model downloads into the app data folder on first use, with a progress bar, and Windows Speech stays active until that download finishes.
- Teach Netty from the Logs tab: a heard or rejected phrase can be mapped to a command, saved under Learned Phrases, and matched before the normal parser.
- Co-Pilot Reflex can stay off, wait for a 5-second Go/Mark/Do it confirmation, or fire automatically. Missile lock, low shields, quantum interdiction, critical hull, and on-foot health each have their own toggle, threshold, and cooldown. Simulator buttons test missile lock, low shields, and quantum interdiction.

### 0.1.0-alpha.7.1

- Only one Windows speech recognizer runs at a time. Restarting the mic, changing the wake word, or switching On My Mark no longer leaves extra listeners that repeat every phrase.
- Netty speaks on a single audio channel. A new command or alert stops the current line; chatter waits if she is already talking. Duplicate identical utterances within 1.5 seconds are ignored.
- When the wake word is Netty, common Windows mishearings such as “at eight” and “that eight” are accepted, and the command grammar lists Netty so dictation is less likely to rewrite the name.
- The Netty orb now sits in its own NETTY CORE bay. Saved layouts from earlier alphas gain that bay automatically, and the orb only rises out of the bay while speaking, summoned, or armed.

### 0.1.0-alpha.7

- The app is now O.R.B.I.T. CoPilot. The Windows installer is `ORBIT-CoPilot-Setup.exe` and upgrades the previous GravesCoPilot install.
- Netty is the default wake word and built-in voice pack: 88 slots and 285 clips ship inside the installer. Custom HCS folders stay optional. Missing clips fall back to Windows TTS.
- The cockpit centers a holographic Netty orb that comes forward while listening, speaking, or waiting On My Mark.
- Quantum jumps call out long transit and the 5 / 3 / 2 / 1 minute and 30 / 10 second marks. Simulator Mode can scrub ETA and force an interdiction.
- Say an action followed by “on my mark”, then Mark or Go. Quiet and talk-to-me control contextual chatter.

### 0.1.0-alpha.6

- Windows speech recognition now reports ready, heard, rejected, and error events, with longer end-of-speech timeouts and a dictation fallback after the wake keyphrase.
- Oxygen, radiation, and high-G callouts use their own sound-pack slots and no longer play a heat clip.
- The Logs tab records mic, parser, and audio events, with Copy Log and Clear.

### 0.1.0-alpha.5

- Local HCS clips no longer overlap Windows TTS. Fallback TTS only speaks when an event has no clip.
- Sound-pack matching now uses HCS folder and spoken-filename phrases, with a searchable clip browser.
- Voice commands accept natural variations and power allocation lines such as half power to shields.
- The cockpit uses MFD bezels, a Power Management panel, and a Ship Systems switchboard.

### 0.1.0-alpha.4

- Cockpit mode bar follows Master Mode, Operator Mode, and locomotion, with a spool sweep while the master mode is changing.
- Voice picker, rate/pitch/volume, and an optional cockpit comms filter.
- Co-Pilot Itinerary panel with Stanton/Pyro presets, arrival checks, and a course-mismatch warning.
- Local HCS-compatible sound-pack loader. Pack audio stays on your machine; nothing copyrighted is bundled.

## License

O.R.B.I.T. CoPilot original code is Apache-2.0. The vendored CIG `.proto` files
remain under the Star Citizen Developer Terms and Licence. See `NOTICE`.
