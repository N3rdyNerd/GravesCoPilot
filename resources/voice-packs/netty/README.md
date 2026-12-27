# Netty built-in voice pack

Drop `manifest.json` and the `audio/` tree here. The loader expects:

```json
{
  "packId": "netty-default",
  "name": "Netty (Built-in Default AI)",
  "version": "1.0.0",
  "slots": {
    "gear_down": [{ "file": "audio/gear_down/gear_down_01.mp3", "text": "Gear down." }]
  }
}
```

This folder ships the default Netty pack: 88 slots and 285 MP3 clips. If a slot or `manifest.json` is missing, O.R.B.I.T. CoPilot falls back to Windows TTS.
