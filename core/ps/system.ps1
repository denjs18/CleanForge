param($P)
Step 15 'Votre PC'
$os = Get-CimInstance Win32_OperatingSystem
$pc = Get-CimInstance Win32_ComputerSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
Step 55 'Erreurs des sept derniers jours'
$errors = @()
try {
  $errors = @(Get-WinEvent -FilterHashtable @{ LogName = 'System'; Level = 1, 2; StartTime = (Get-Date).AddDays(-7) } -MaxEvents 300 -ErrorAction Stop |
    Group-Object ProviderName | Sort-Object Count -Descending | Select-Object -First 12 | ForEach-Object {
      @{ source = $_.Name; count = $_.Count; last = $_.Group[0].TimeCreated.ToString('yyyy-MM-ddTHH:mm:ss'); message = ([string]$_.Group[0].Message -split "`n")[0] }
    })
} catch { if ($_.FullyQualifiedErrorId -notlike 'NoMatchingEventsFound*') { $errors = $null } }
$pending = (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Component Based Servicing\RebootPending') -or (Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\WindowsUpdate\Auto Update\RebootRequired')
@{ os = $os.Caption; build = "$($os.Version)"; boot = $os.LastBootUpTime.ToString('yyyy-MM-ddTHH:mm:ss'); maker = $pc.Manufacturer; model = $pc.Model
   cpu = ([string]$cpu.Name).Trim(); ram = [double]$pc.TotalPhysicalMemory; errors = $errors; rebootPending = $pending }
