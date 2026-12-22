param($P)
[void](Register-ScheduledTask -TaskPath '\CleanForge\' -TaskName ([string]$P.name) -Xml ([string]$P.xml) -Force)
@{ ok = $true }
