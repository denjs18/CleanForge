param($P)
@{ tasks = @(Get-ScheduledTask -TaskPath '\CleanForge\' -ErrorAction SilentlyContinue | ForEach-Object {
  $info = $_ | Get-ScheduledTaskInfo
  @{ name = $_.TaskName; enabled = [bool]$_.Settings.Enabled
     next = $(if ($info.NextRunTime) { $info.NextRunTime.ToString('yyyy-MM-ddTHH:mm:ss') } else { $null })
     last = $(if ($info.LastRunTime -and $info.LastRunTime.Year -gt 2000) { $info.LastRunTime.ToString('yyyy-MM-ddTHH:mm:ss') } else { $null }) }
}) }
