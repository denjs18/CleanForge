param($P)
Get-ScheduledTask -TaskPath '\CleanForge\' -TaskName ([string]$P.name) -ErrorAction SilentlyContinue | Unregister-ScheduledTask -Confirm:$false
@{ ok = $true }
