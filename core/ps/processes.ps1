param($P)
Step 10 'Lecture des programmes ouverts'
$session = [Diagnostics.Process]::GetCurrentProcess().SessionId
$before = @{}
foreach ($p in [Diagnostics.Process]::GetProcesses()) { try { $before[$p.Id] = $p.TotalProcessorTime.TotalMilliseconds } catch { } }
$watch = [Diagnostics.Stopwatch]::StartNew()
Step 40 'Mesure du processeur pendant une seconde'
Start-Sleep -Milliseconds 1000
$elapsed = $watch.Elapsed.TotalMilliseconds * [Environment]::ProcessorCount
Step 85 'Classement'
$list = @(foreach ($p in [Diagnostics.Process]::GetProcesses()) {
  if ($p.Id -le 4) { continue }
  $cpu = 0
  try { if ($before.ContainsKey($p.Id)) { $cpu = [Math]::Max(0, ($p.TotalProcessorTime.TotalMilliseconds - $before[$p.Id]) * 100 / $elapsed) } } catch { }
  $label = ''
  try { $label = [string]$p.MainModule.FileVersionInfo.FileDescription } catch { }
  @{ id = $p.Id; name = $p.ProcessName; label = $label; cpu = [Math]::Round($cpu, 1); ram = [double]$p.WorkingSet64; mine = ($p.SessionId -eq $session) }
})
@{ processes = $list }
