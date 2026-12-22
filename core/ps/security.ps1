param($P)
Step 10 'Antivirus'
$antivirus = @()
try {
  $antivirus = @(Get-CimInstance -Namespace root/SecurityCenter2 -ClassName AntiVirusProduct | ForEach-Object {
    @{ name = $_.displayName; active = ((($_.productState -shr 12) -band 0xF) -eq 1); fresh = ((($_.productState -shr 4) -band 0xF) -eq 0) }
  })
} catch { }
$defender = $null
try {
  $s = Get-MpComputerStatus
  $defender = @{ realtime = [bool]$s.RealTimeProtectionEnabled; enabled = [bool]$s.AntivirusEnabled; signatureAge = [int64]$s.AntivirusSignatureAge
    quickScan = $(if ($s.QuickScanEndTime) { $s.QuickScanEndTime.ToString('yyyy-MM-dd') } else { $null })
    fullScan = $(if ($s.FullScanEndTime) { $s.FullScanEndTime.ToString('yyyy-MM-dd') } else { $null }) }
} catch { }
Step 60 'Pare-feu'
$firewall = @()
try { $firewall = @(Get-NetFirewallProfile | ForEach-Object { @{ name = [string]$_.Name; on = ([int]$_.Enabled -eq 1) } }) } catch { }
Step 85 'Contrôle de compte'
$uac = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -ErrorAction SilentlyContinue).EnableLUA
@{ antivirus = $antivirus; defender = $defender; firewall = $firewall; uac = ($uac -ne 0) }
