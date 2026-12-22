param($P)
Step 20 'Lecture des services'
$list = @(Get-CimInstance Win32_Service | Where-Object { $_.StartMode -eq 'Auto' -or @($P.keep) -contains $_.Name } | ForEach-Object {
  @{ name = $_.Name; label = $_.DisplayName; running = ($_.State -eq 'Running'); path = [string]$_.PathName; mode = $_.StartMode; delayed = [bool]$_.DelayedAutoStart; description = [string]$_.Description }
})
@{ services = $list }
