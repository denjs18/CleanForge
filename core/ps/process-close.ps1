param($P)
$own = $PID
$targets = @(Get-Process -Name ([Management.Automation.WildcardPattern]::Escape([string]$P.name)) -ErrorAction SilentlyContinue | Where-Object { $_.Id -ne $own })
if (-not $targets.Count) { return @{ closed = 0; left = 0 } }
if (-not $P.force) {
  # Demande polie : le programme peut proposer d'enregistrer le travail en cours.
  foreach ($t in $targets) { try { [void]$t.CloseMainWindow() } catch { } }
  $limit = [DateTime]::UtcNow.AddSeconds(5)
  while ([DateTime]::UtcNow -lt $limit -and @($targets | Where-Object { -not $_.HasExited }).Count) { Start-Sleep -Milliseconds 200 }
} else {
  foreach ($t in $targets) { try { Stop-Process -Id $t.Id -Force -ErrorAction Stop } catch { } }
  Start-Sleep -Milliseconds 500
}
$left = @($targets | Where-Object { try { -not $_.HasExited } catch { $true } }).Count
@{ closed = $targets.Count - $left; left = $left }
