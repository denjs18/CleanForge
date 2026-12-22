param($P)
$roots = @(
  @{ id = 'm64'; path = 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall'; label = 'Applications installées pour tous' },
  @{ id = 'm32'; path = 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall'; label = 'Applications 32 bits' },
  @{ id = 'user'; path = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall'; label = 'Applications de votre compte' }
)
$apps = @()
$i = 0
foreach ($r in $roots) {
  Step (5 + 25 * $i) $r.label
  $i++
  if (-not (Test-Path -LiteralPath $r.path)) { continue }
  foreach ($k in Get-ChildItem -LiteralPath $r.path -ErrorAction SilentlyContinue) {
    $name = $k.GetValue('DisplayName')
    if (-not $name -or $k.GetValue('SystemComponent') -eq 1 -or $k.GetValue('ParentKeyName') -or $k.GetValue('ReleaseType')) { continue }
    $apps += @{
      id = "$($r.id)|$($k.PSChildName)"; name = [string]$name; version = [string]$k.GetValue('DisplayVersion'); publisher = [string]$k.GetValue('Publisher')
      installed = [string]$k.GetValue('InstallDate'); size = [double]($k.GetValue('EstimatedSize') -as [double]) * 1024
      location = [string]$k.GetValue('InstallLocation'); icon = [string]$k.GetValue('DisplayIcon'); removable = [bool]$k.GetValue('UninstallString')
    }
  }
}
Step 80 'Dernières utilisations'
# Windows note ici les programmes ouverts depuis le menu ou le bureau.
$used = @()
Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\UserAssist' -ErrorAction SilentlyContinue | ForEach-Object {
  $count = Join-Path $_.PSPath 'Count'
  if (Test-Path -LiteralPath $count) {
    $key = Get-Item -LiteralPath $count
    foreach ($n in $key.GetValueNames()) {
      $v = $key.GetValue($n)
      if ($v -is [byte[]] -and $v.Length -ge 68) {
        $t = [BitConverter]::ToInt64($v, 60)
        if ($t -gt 0) { try { $used += @{ name = $n; at = [DateTime]::FromFileTimeUtc($t).ToString('yyyy-MM-dd') } } catch { } }
      }
    }
  }
}
@{ apps = @($apps); used = @($used) }
