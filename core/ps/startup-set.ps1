param($P)
$ok = 'Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved'
$keys = @{
  'user' = "HKEY_CURRENT_USER\$ok\Run"; 'machine' = "HKEY_LOCAL_MACHINE\$ok\Run"; 'machine32' = "HKEY_LOCAL_MACHINE\$ok\Run32"
  'user-folder' = "HKEY_CURRENT_USER\$ok\StartupFolder"; 'machine-folder' = "HKEY_LOCAL_MACHINE\$ok\StartupFolder"
}
$key = $keys[[string]$P.source]
if (-not $key -or -not $P.name) { throw 'Programme de démarrage inconnu.' }
$bytes = New-Object byte[] 12
if ($P.enabled) { $bytes[0] = 2 } else {
  $bytes[0] = 3
  [BitConverter]::GetBytes([DateTime]::UtcNow.ToFileTimeUtc()).CopyTo($bytes, 4)
}
[Microsoft.Win32.Registry]::SetValue($key, [string]$P.name, $bytes, [Microsoft.Win32.RegistryValueKind]::Binary)
@{ ok = $true }
