param($P)
Step 10 'Interfaces réseau'
# Commandes de base plutôt que Get-NetIPConfiguration, qui échoue quand deux cartes partagent le même index.
$ips = @(Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue)
$routes = @(Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Sort-Object RouteMetric)
$servers = @(Get-DnsClientServerAddress -ErrorAction SilentlyContinue)
$adapters = @(Get-NetAdapter -ErrorAction SilentlyContinue | Sort-Object ifIndex | ForEach-Object {
  $a = $_; $index = $a.ifIndex
  $ip = $ips | Where-Object { $_.InterfaceIndex -eq $index } | Select-Object -First 1
  $route = $routes | Where-Object { $_.InterfaceIndex -eq $index } | Select-Object -First 1
  @{ name = [string]$a.Name; description = [string]$a.InterfaceDescription; up = ([string]$a.Status -eq 'Up'); speed = [string]$a.LinkSpeed
     ipv4 = [string]$ip.IPAddress; gateway = [string]$route.NextHop
     dns = @($servers | Where-Object { $_.InterfaceIndex -eq $index } | ForEach-Object { $_.ServerAddresses } | Select-Object -Unique | ForEach-Object { [string]$_ }) }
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
