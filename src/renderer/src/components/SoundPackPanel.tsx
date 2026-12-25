import { useEffect, useMemo, useState } from 'react'
import { SOUND_EVENTS, filterClips, type SoundClip } from '../../../shared/soundpack'
import type { AppConfig } from '../../../shared/types'
import { previewClip } from '../audio'

export function SoundPackPanel({
  config,
  save
}: {
  config: AppConfig
  save: (patch: Partial<AppConfig>) => Promise<void>
}) {
  const [clips, setClips] = useState<SoundClip[]>([])
  const [matches, setMatches] = useState<Record<string, string[]>>({})
  const [query, setQuery] = useState('')
  const [picking, setPicking] = useState<string | null>(null)

  useEffect(() => {
    if (!config.soundPackPath) return
    void window.graves.scanSoundPack().then((result) => {
      setClips(result.clips)
      setMatches(result.matches)
    })
  }, [config.soundPackPath])

  const matchedEvents = SOUND_EVENTS.filter((event) => (config.soundPackOverrides[event] || matches[event]?.length)).length
  const visible = useMemo(() => filterClips(clips, query).slice(0, 80), [clips, query])

  return (
    <>
      <h2>Voice / Sound Pack</h2>
      <p className="help">
        Optional extra: point O.R.B.I.T. CoPilot at a local HCS or custom folder. Netty is the default built-in pack.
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
        Fallback to Windows TTS when an event has no sound-pack clip
      </label>
      <p className="help">When a mapped clip plays, Windows TTS stays silent. TTS fallback only runs if no clip played.</p>
      <label>
        Search clips by folder or spoken phrase
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="shields, power management, affirmative" />
      </label>
      <div className="sound-map">
        {SOUND_EVENTS.map((event) => {
          const options = matches[event] ?? []
          const selected = config.soundPackOverrides[event] ?? ''
          return (
            <div key={event} className="sound-row">
              <b>{event}</b>
              <span className="help">{selected || options[0] || 'No clip'}</span>
              <button onClick={() => setPicking(picking === event ? null : event)}>Browse</button>
              <button
                onClick={async () => {
                  const path = selected || options[0]
                  if (!path) return
                  window.speechSynthesis.cancel()
                  const bytes = await window.graves.readSoundClip(path)
                  await previewClip(bytes, config)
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
              {picking === event && (
                <div className="clip-browser">
                  {visible.map((clip) => (
                    <button
                      key={clip.path}
                      onClick={() => {
                        void save({ soundPackOverrides: { ...config.soundPackOverrides, [event]: clip.path } })
                        setPicking(null)
                      }}
                    >
                      {clip.folder ? `${clip.folder} / ` : ''}
                      {clip.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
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
    </>
  )
}
