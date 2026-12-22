param($P)
$paths = @{
  m64 = 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall'; m32 = 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'
  user = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall'
}
$root, $key = ([string]$P.id) -split '\|', 2
if (-not $paths[$root] -or -not $key -or $key -match '[\\/]') { throw 'Application inconnue.' }
$path = Join-Path $paths[$root] $key
if (-not (Test-Path -LiteralPath $path)) { return @{ removed = $true } }
# La commande vient du registre de Windows, jamais de l'interface.
$command = [Environment]::ExpandEnvironmentVariables([string](Get-Item -LiteralPath $path).GetValue('UninstallString')).Trim()
$arguments = ''
if ($command -match '(?i)msiexec' -and $command -match '(\{[0-9A-Fa-f-]{36}\})') { $file = 'msiexec.exe'; $arguments = "/x $($Matches[1])" }
elseif ($command -match '^"([^"]+)"\s*(.*)$') { $file = $Matches[1]; $arguments = $Matches[2] }
elseif ($command -match '(?i)^(.+?\.(exe|cmd|bat))(\s+.*)?$') { $file = $Matches[1]; $arguments = ([string]$Matches[3]).Trim() }
else { throw 'Cette application ne fournit pas de programme de désinstallation reconnu.' }
$start = @{ FilePath = $file; PassThru = $true }
if ($arguments) { $start.ArgumentList = $arguments }
$process = Start-Process @start
$process.WaitForExit()
Start-Sleep -Milliseconds 800
@{ removed = -not (Test-Path -LiteralPath $path) }
