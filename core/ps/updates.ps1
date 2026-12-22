param($P)
Step 15 'Interrogation de Windows Update'
$found = (New-Object -ComObject Microsoft.Update.Session).CreateUpdateSearcher().Search("IsInstalled=0 and IsHidden=0 and Type='Software'")
@{ updates = @($found.Updates | ForEach-Object { @{ title = [string]$_.Title; critical = [bool]($_.MsrcSeverity) } }) }
