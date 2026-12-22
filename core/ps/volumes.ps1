param($P)
Step 10 'Lecture des partitions'
$volumes = @(Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=3' | Where-Object { $_.Size } | ForEach-Object {
  @{ id = $_.DeviceID; name = $_.VolumeName; size = [double]$_.Size; free = [double]$_.FreeSpace }
})
Step 55 'État des disques'
$disks = @()
try {
  # Valeurs brutes : les libellés changent avec la langue de Windows.
  $disks = @(Get-PhysicalDisk | ForEach-Object {
    @{ name = $_.FriendlyName; size = [double]$_.Size
       health = [int]$_.CimInstanceProperties['HealthStatus'].Value
       media = [int]$_.CimInstanceProperties['MediaType'].Value }
  })
} catch { }
@{ volumes = $volumes; disks = $disks }
