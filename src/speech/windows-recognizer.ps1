# Local Windows speech recognition for O.R.B.I.T. CoPilot.
# Reads one JSON line { "phrases": [...], "keyphrase": "Netty", "armed": false, "wakeAliases": [...] } from stdin,
# then writes structured JSON lines on stdout.
# Uses a synchronous Recognize() loop so Windows PowerShell 5.1 never has to
# marshal async System.Speech callbacks through a PowerShell runspace.

$ErrorActionPreference = 'Stop'

function Write-SpeechEvent([hashtable]$event) {
  $json = ($event | ConvertTo-Json -Compress)
  [Console]::Out.WriteLine($json)
  [Console]::Out.Flush()
}

function Test-WakePrefix([string]$spoken, [string[]]$aliases) {
  foreach ($alias in $aliases) {
    if (-not $alias) { continue }
    if ($spoken -eq $alias -or $spoken.StartsWith("$alias ")) { return $true }
  }
  return $false
}

try {
  Add-Type -AssemblyName System.Speech

  $line = [Console]::In.ReadLine()
  if (-not $line) { throw 'No grammar payload received.' }
  $payload = $line | ConvertFrom-Json
  $phrases = @($payload.phrases)
  $keyphrase = [string]$payload.keyphrase
  $armed = [bool]$payload.armed
  if (-not $keyphrase) { $keyphrase = 'Netty' }
  if ($phrases.Count -eq 0) { throw 'Grammar phrase list was empty.' }

  $aliases = @()
  if ($payload.wakeAliases) { $aliases = @($payload.wakeAliases | ForEach-Object { ([string]$_).ToLowerInvariant() }) }
  if ($aliases.Count -eq 0) { $aliases = @($keyphrase.ToLowerInvariant()) }

  $choices = New-Object System.Speech.Recognition.Choices
  foreach ($phrase in $phrases) {
    if ($phrase) { [void]$choices.Add([string]$phrase) }
  }

  $builder = New-Object System.Speech.Recognition.GrammarBuilder
  $builder.Append($choices)
  $commandGrammar = New-Object System.Speech.Recognition.Grammar($builder)
  $commandGrammar.Name = 'commands'
  $commandGrammar.Priority = 127
  $commandGrammar.Weight = 1.0
  $dictation = New-Object System.Speech.Recognition.DictationGrammar
  $dictation.Name = 'dictation'
  $dictation.Priority = 0
  $dictation.Weight = 0.1

  $engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine
  $engine.SetInputToDefaultAudioDevice()
  $engine.LoadGrammar($commandGrammar)
  $engine.LoadGrammar($dictation)
  $engine.BabbleTimeout = [TimeSpan]::FromSeconds(0)
  $engine.InitialSilenceTimeout = [TimeSpan]::FromSeconds(0)
  $engine.EndSilenceTimeout = [TimeSpan]::FromMilliseconds(500)
  $engine.EndSilenceTimeoutAmbiguous = [TimeSpan]::FromMilliseconds(700)

  Write-SpeechEvent @{
    type = 'ready'
    recognizer = $engine.RecognizerInfo.Name
    phrases = $phrases.Count
  }

  while ($true) {
    $result = $engine.Recognize()
    if (-not $result) { continue }
    $text = [string]$result.Text
    $confidence = [double]$result.Confidence
    $grammarName = 'commands'
    if ($result.Grammar -and $result.Grammar.Name) { $grammarName = [string]$result.Grammar.Name }

    if ($grammarName -eq 'dictation') {
      $spoken = $text.ToLowerInvariant()
      $startsWithWake = Test-WakePrefix $spoken $aliases
      $markWord = $armed -and (@('mark','go','execute','do it','now','cancel','stand down','belay that','abort') -contains $spoken)
      if (($startsWithWake -or $markWord) -and $confidence -ge 0.55) {
        Write-SpeechEvent @{ type = 'heard'; text = $text; confidence = $confidence; grammar = 'dictation' }
      } else {
        Write-SpeechEvent @{ type = 'rejected'; text = $text; confidence = $confidence }
      }
      continue
    }

    if ($confidence -ge 0.40) {
      Write-SpeechEvent @{ type = 'heard'; text = $text; confidence = $confidence; grammar = 'commands' }
    } else {
      Write-SpeechEvent @{ type = 'rejected'; text = $text; confidence = $confidence }
    }
  }
} catch {
  Write-SpeechEvent @{ type = 'error'; message = $_.Exception.Message }
  exit 1
}
