param($P)
Step 10 'Recherche des bibliothèques de jeux'
$steam = [string](Get-ItemProperty 'HKCU:\Software\Valve\Steam' -ErrorAction SilentlyContinue).SteamPath
$gog = @(Get-ChildItem 'HKLM:\SOFTWARE\WOW6432Node\GOG.com\Games' -ErrorAction SilentlyContinue | ForEach-Object {
  @{ name = [string]$_.GetValue('gameName'); path = [string]$_.GetValue('path') }
})
$blizzard = @(Get-ChildItem 'HKLM:\SOFTWARE\WOW6432Node\Blizzard Entertainment' -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -ne 'Battle.net' -and $_.GetValue('InstallPath') } | ForEach-Object {
  @{ name = $_.PSChildName; path = [string]$_.GetValue('InstallPath') }
})
$bedrock = $null
try { $bedrock = [string](Get-AppxPackage -Name 'Microsoft.MinecraftUWP').InstallLocation } catch { }
@{ steam = $steam; gog = $gog; blizzard = $blizzard; bedrock = $bedrock }
