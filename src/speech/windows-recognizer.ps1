# Local Windows speech recognition for GravesCoPilot.
# Reads one JSON line { "phrases": ["Computer landing gear up", ...] } from stdin,
# then writes each recognized phrase as a line on stdout.
# Uses System.Speech so it works offline with no API keys.

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech

$line = [Console]::In.ReadLine()
if (-not $line) { exit 1 }
$payload = $line | ConvertFrom-Json
$phrases = @($payload.phrases)
if ($phrases.Count -eq 0) { exit 1 }

$choices = New-Object System.Speech.Recognition.Choices
foreach ($phrase in $phrases) {
  if ($phrase) { [void]$choices.Add([string]$phrase) }
}

$builder = New-Object System.Speech.Recognition.GrammarBuilder
$builder.Append($choices)
$grammar = New-Object System.Speech.Recognition.Grammar($builder)

$engine = New-Object System.Speech.Recognition.SpeechRecognitionEngine
$engine.SetInputToDefaultAudioDevice()
$engine.LoadGrammar($grammar)
$engine.BabbleTimeout = [TimeSpan]::FromSeconds(0)
$engine.EndSilenceTimeout = [TimeSpan]::FromMilliseconds(150)
$engine.EndSilenceTimeoutAmbiguous = [TimeSpan]::FromMilliseconds(250)

$engine.add_SpeechRecognized({
  param($sender, $event)
  if ($event.Result -and $event.Result.Confidence -ge 0.55) {
    [Console]::Out.WriteLine($event.Result.Text)
    [Console]::Out.Flush()
  }
})

$engine.RecognizeAsync([System.Speech.Recognition.RecognizeMode]::Multiple)
while ($true) { Start-Sleep -Seconds 1 }
