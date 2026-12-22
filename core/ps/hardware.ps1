param($P)
Step 10 'Batterie'
$battery = $null
$charge = Get-CimInstance Win32_Battery -ErrorAction SilentlyContinue | Select-Object -First 1
if ($charge) {
  $battery = @{ charge = [int]$charge.EstimatedChargeRemaining; plugged = ($charge.BatteryStatus -ne 1); design = $null; full = $null; cycles = $null }
  $file = Join-Path ([IO.Path]::GetTempPath()) ("cleanforge-" + [Guid]::NewGuid().ToString('N') + '.xml')
  try {
    [void](powercfg.exe /batteryreport /xml /output $file)
    $report = ([xml](Get-Content -LiteralPath $file -Raw -Encoding UTF8)).BatteryReport.Batteries.Battery | Select-Object -First 1
    if ($report) { $battery.design = [double]$report.DesignCapacity; $battery.full = [double]$report.FullChargeCapacity; $battery.cycles = [int]$report.CycleCount }
  } catch { } finally { Remove-Item -LiteralPath $file -Force -ErrorAction SilentlyContinue }
}
Step 45 'Températures'
$zones = @()
try { $zones = @(Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature | ForEach-Object { @{ name = $_.InstanceName; celsius = [Math]::Round($_.CurrentTemperature / 10 - 273.15, 1) } }) } catch { }
if (-not $zones.Count) {
  try { $zones = @(Get-CimInstance Win32_PerfFormattedData_Counters_ThermalZoneInformation | Where-Object { $_.Temperature -gt 273 } | ForEach-Object { @{ name = $_.Name; celsius = [double]$_.Temperature - 273 } }) } catch { }
}
Step 70 'Écrans et carte graphique'
$cards = @(Get-CimInstance Win32_VideoController | ForEach-Object {
  @{ name = $_.Name; driver = $_.DriverVersion; width = [int]$_.CurrentHorizontalResolution; height = [int]$_.CurrentVerticalResolution; refresh = [int]$_.CurrentRefreshRate }
})
$modes = @()
try {
  $modes = @(Get-CimInstance CIM_VideoControllerResolution | Group-Object HorizontalResolution, VerticalResolution | ForEach-Object {
    @{ width = [int]$_.Group[0].HorizontalResolution; height = [int]$_.Group[0].VerticalResolution; refresh = [int]($_.Group | Measure-Object RefreshRate -Maximum).Maximum }
  })
} catch { }
$native = @()
try {
  $native = @(Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorListedSupportedSourceModes | ForEach-Object {
    $m = $_.MonitorSourceModes[$_.PreferredMonitorSourceModeIndex]
    @{ width = [int]$m.HorizontalActivePixels; height = [int]$m.VerticalActivePixels }
  })
} catch { }
@{ battery = $battery; zones = $zones; cards = $cards; modes = $modes; native = $native }
