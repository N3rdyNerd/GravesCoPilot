import { useEffect, useState } from 'react'
import { SOUND_EVENTS, type SoundClip } from '../../../shared/soundpack'
import type { AppConfig } from '../../../shared/types'
import { playClip } from '../audio'

export function SoundPackPanel({
  config,
  save
}: {
  config: AppConfig
  save: (patch: Partial<AppConfig>) => Promise<void>
}) {
  const [clips, setClips] = useState<SoundClip[]>([])
  const [matches, setMatches] = useState<Record<string, string[]>>({})

  useEffect(() => {
    if (!config.soundPackPath) return
    void window.graves.scanSoundPack().then((result) => {
      setClips(result.clips)
      setMatches(result.matches)
    })
  }, [config.soundPackPath])

  const matchedEvents = SOUND_EVENTS.filter((event) => (config.soundPackOverrides[event] || matches[event]?.length)).length

  return (
    <>
      <h2>Voice / Sound Pack</h2>
      <p className="help">
        Point GravesCoPilot at a local HCS or custom folder. No copyrighted pack files are bundled with the app.
      </p>
      <label className="switch">
        <input
          type="checkbox"
          checked={config.soundPackEnabled}
          onChange={(event) => void save({ soundPackEnabled: event.target.checked })}
        />
        Use local sound pack
      </label>
      <div className="itinerary-actions">
        <button
          onClick={async () => {
            const result = await window.graves.chooseSoundPack()
            if (!result) return
            setClips(result.clips)
            setMatches(result.matches)
          }}
        >
          Choose Folder...
        </button>
        <span className="help">{config.soundPackPath || 'No folder selected'}</span>
      </div>
      <p className="help">
        Scanned {clips.length} clips · matched {matchedEvents} of {SOUND_EVENTS.length} events
      </p>
      <label className="switch">
        <input type="checkbox" checked={config.ttsFallback} onChange={(event) => void save({ ttsFallback: event.target.checked })} />
        TTS Fallback for dynamic text
      </label>
      <div className="sound-map">
        {SOUND_EVENTS.map((event) => {
          const options = matches[event] ?? []
          const selected = config.soundPackOverrides[event] ?? ''
          return (
            <label key={event}>
              {event}
              <select
                value={selected}
                onChange={(eventChange) =>
                  void save({
                    soundPackOverrides: { ...config.soundPackOverrides, [event]: eventChange.target.value }
                  })
                }
              >
                <option value="">Auto ({options.length})</option>
                {clips.map((clip) => (
                  <option key={clip.path} value={clip.path}>
                    {clip.folder ? `${clip.folder}/` : ''}
                    {clip.name}
                  </option>
                ))}
              </select>
              <button
                onClick={async () => {
                  const path = selected || options[0]
                  if (!path) return
                  const bytes = await window.graves.readSoundClip(path)
                  await playClip(bytes, config)
                }}
              >
                Preview
              </button>
              <button
                onClick={() => {
                  const next = { ...config.soundPackOverrides }
                  delete next[event]
                  void save({ soundPackOverrides: next })
                }}
              >
                Clear
              </button>
            </label>
          )
        })}
      </div>
      <h2>VoiceAttack Bridge</h2>
      <label className="switch">
        <input
          type="checkbox"
          checked={config.voiceAttackEnabled}
          onChange={(event) => void save({ voiceAttackEnabled: event.target.checked })}
        />
        Send events to VoiceAttack
      </label>
      <label>
        VoiceAttack.exe path
        <input value={config.voiceAttackPath} onChange={(event) => void save({ voiceAttackPath: event.target.value })} />
      </label>
      <div className="sound-map">
        {SOUND_EVENTS.map((event) => (
          <label key={`va-${event}`}>
            {event} command
            <input
              value={config.voiceAttackCommands[event] ?? ''}
              onChange={(eventChange) =>
                void save({ voiceAttackCommands: { ...config.voiceAttackCommands, [event]: eventChange.target.value } })
              }
            />
          </label>
        ))}
      </div>
    </>
  )
}
