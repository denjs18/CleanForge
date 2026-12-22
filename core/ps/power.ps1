param($P)
Step 20 "Modes d'alimentation"
# On ne lit que les identifiants et les nombres : les phrases sont traduites.
$guid = '[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}'
$active = if ("$(powercfg.exe /getactivescheme)" -match "($guid)") { $Matches[1].ToLower() } else { $null }
$plans = @(powercfg.exe /list | ForEach-Object { if ($_ -match "($guid)\s+\((.+)\)") { @{ id = $Matches[1].ToLower(); name = $Matches[2].Trim() } } })
Step 60 'Délais de veille'
function Delays($group, $setting) {
  $values = @([regex]::Matches((powercfg.exe /query SCHEME_CURRENT $group $setting | Out-String), '0x[0-9a-fA-F]{8}') | ForEach-Object { [Convert]::ToInt64($_.Value, 16) })
  if ($values.Count -lt 2) { return @($null, $null) }
  # Les deux dernières valeurs sont toujours : sur secteur, puis sur batterie.
  return @([Math]::Round($values[-2] / 60), [Math]::Round($values[-1] / 60))
}
$screen = Delays 'SUB_VIDEO' 'VIDEOIDLE'
$sleep = Delays 'SUB_SLEEP' 'STANDBYIDLE'
$capture = (Get-ItemProperty 'HKCU:\System\GameConfigStore' -ErrorAction SilentlyContinue).GameDVR_Enabled
$record = (Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\GameDVR' -ErrorAction SilentlyContinue).AppCaptureEnabled
@{ active = $active; plans = $plans; screenAc = $screen[0]; screenDc = $screen[1]; sleepAc = $sleep[0]; sleepDc = $sleep[1]; gameDvr = $capture; appCapture = $record }
