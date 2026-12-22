param($P)
$run = 'Software\Microsoft\Windows\CurrentVersion\Run'
$ok = 'Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved'
$sources = @(
  @{ id = 'user'; root = 'HKCU:\'; key = $run; approved = "$ok\Run"; admin = $false },
  @{ id = 'machine'; root = 'HKLM:\'; key = $run; approved = "$ok\Run"; admin = $true },
  @{ id = 'machine32'; root = 'HKLM:\'; key = 'Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Run'; approved = "$ok\Run32"; admin = $true },
  @{ id = 'user-folder'; root = 'HKCU:\'; folder = 'Startup'; approved = "$ok\StartupFolder"; admin = $false },
  @{ id = 'machine-folder'; root = 'HKLM:\'; folder = 'CommonStartup'; approved = "$ok\StartupFolder"; admin = $true }
)
$items = @()
$i = 0
foreach ($s in $sources) {
  Step (10 + 18 * $i) $(if ($s.folder) { 'Lecture des dossiers de démarrage' } else { 'Lecture du registre' })
  $i++
  $flags = $null
  if (Test-Path -LiteralPath ($s.root + $s.approved)) { $flags = Get-Item -LiteralPath ($s.root + $s.approved) }
  $found = @()
  if ($s.folder) {
    $dir = [Environment]::GetFolderPath($s.folder)
    if ($dir -and (Test-Path -LiteralPath $dir)) {
      $shell = New-Object -ComObject WScript.Shell
      $found = @(Get-ChildItem -LiteralPath $dir -File -Force | Where-Object { $_.Name -ne 'desktop.ini' } | ForEach-Object {
        $target = $_.FullName
        if ($_.Extension -eq '.lnk') { try { $target = $shell.CreateShortcut($_.FullName).TargetPath } catch { } }
        @{ name = $_.Name; label = $_.BaseName; command = $target }
      })
    }
  } elseif (Test-Path -LiteralPath ($s.root + $s.key)) {
    $key = Get-Item -LiteralPath ($s.root + $s.key)
    $found = @($key.GetValueNames() | Where-Object { $_ } | ForEach-Object { @{ name = $_; label = $_; command = [string]$key.GetValue($_) } })
  }
  foreach ($f in $found) {
    $flag = $null
    if ($flags) { $flag = $flags.GetValue($f.name) }
    # Même marque que le Gestionnaire des tâches : premier octet impair = désactivé.
    $items += @{ source = $s.id; admin = $s.admin; name = $f.name; label = $f.label; command = $f.command
                 enabled = -not ($flag -is [byte[]] -and $flag.Length -gt 0 -and ($flag[0] -band 1)) }
  }
}
@{ items = @($items) }
