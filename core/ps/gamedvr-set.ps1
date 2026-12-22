param($P)
# Une valeur nulle signifie « absente à l'origine » : on la retire.
function Put($key, $name, $value) {
  if ($null -eq $value) { if (Test-Path -LiteralPath $key) { Remove-ItemProperty -LiteralPath $key -Name $name -ErrorAction SilentlyContinue } return }
  if (-not (Test-Path -LiteralPath $key)) { [void](New-Item -Path $key -Force) }
  [void](New-ItemProperty -LiteralPath $key -Name $name -Value ([int]$value) -PropertyType DWord -Force)
}
Put 'HKCU:\System\GameConfigStore' 'GameDVR_Enabled' $P.gameDvr
Put 'HKCU:\Software\Microsoft\Windows\CurrentVersion\GameDVR' 'AppCaptureEnabled' $P.appCapture
@{ ok = $true }
