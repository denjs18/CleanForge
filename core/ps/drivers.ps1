param($P)
Step 10 'Lecture des pilotes'
$all = @(Get-CimInstance Win32_PnPSignedDriver | Where-Object { $_.DeviceName -and $_.DriverVersion })
Step 80 'Dates et signatures'
@{ drivers = @($all | ForEach-Object {
  @{ name = $_.DeviceName; version = $_.DriverVersion; date = $(if ($_.DriverDate) { $_.DriverDate.ToString('yyyy-MM-dd') } else { $null })
     vendor = [string]$_.DriverProviderName; class = [string]$_.DeviceClass; signed = [bool]$_.IsSigned }
}) }
