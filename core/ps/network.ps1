param($P)
Step 10 'Interfaces réseau'
$adapters = @(Get-NetIPConfiguration -ErrorAction SilentlyContinue | ForEach-Object {
  $a = $_.NetAdapter
  @{ name = $_.InterfaceAlias; description = $_.InterfaceDescription; up = ($a.Status -eq 'Up'); speed = [string]$a.LinkSpeed
     ipv4 = [string](@($_.IPv4Address)[0].IPAddress); gateway = [string](@($_.IPv4DefaultGateway)[0].NextHop)
     dns = @($_.DNSServer.ServerAddresses | Select-Object -Unique | ForEach-Object { [string]$_ }) }
})
Step 45 'Programmes connectés'
$names = @{}
Get-Process | ForEach-Object { $names[[int]$_.Id] = $_.ProcessName }
$connections = @(Get-NetTCPConnection -State Established -ErrorAction SilentlyContinue |
  Where-Object { $_.RemoteAddress -notmatch '^(127\.|::1$|0\.0\.0\.0$)' } | Group-Object OwningProcess | ForEach-Object {
    $name = $names[[int]$_.Name]
    @{ name = $(if ($name) { $name } else { 'System' }); count = $_.Count; remotes = @($_.Group | Select-Object -ExpandProperty RemoteAddress -Unique | Select-Object -First 5 | ForEach-Object { [string]$_ }) }
  })
Step 75 'Temps de réponse'
$ping = $null
$probe = New-Object System.Net.NetworkInformation.Ping
$times = @()
foreach ($i in 1..3) { try { $r = $probe.Send('1.1.1.1', 1500); if ($r.Status -eq 'Success') { $times += $r.RoundtripTime } } catch { } }
if ($times.Count) { $ping = [Math]::Round(($times | Measure-Object -Average).Average) }
@{ adapters = $adapters; connections = $connections; ping = $ping }
