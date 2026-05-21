const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const path = require('path')
const { exec, spawn } = require('child_process')
const fs = require('fs')
const os = require('os')

const isDev = process.env.NODE_ENV === 'development' || !app.isPackaged

// Log file path
const logFile = path.join(app.getPath('userData'), 'optimizer-log.txt')
const historyFile = path.join(app.getPath('userData'), 'scan-history.json')

function logAction(message) {
  const timestamp = new Date().toISOString()
  const line = `[${timestamp}] ${message}\n`
  fs.appendFileSync(logFile, line, 'utf8')
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 900,
    minHeight: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
    titleBarStyle: 'default',
    icon: path.join(__dirname, 'assets', 'logo CleanForge.png'),
    title: 'CleanForge',
    backgroundColor: '#F6F8FB',
  })

  if (isDev) {
    win.loadURL('http://localhost:5173')
    win.webContents.openDevTools()
  } else {
    win.loadFile(path.join(__dirname, 'dist', 'index.html'))
  }
}

app.whenReady().then(() => {
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

// Utility: run PowerShell command and return stdout
function runPS(command) {
  return new Promise((resolve, reject) => {
    const ps = spawn('powershell.exe', [
      '-NoProfile',
      '-NonInteractive',
      '-ExecutionPolicy', 'Bypass',
      '-Command', command,
    ])
    let stdout = ''
    let stderr = ''
    ps.stdout.on('data', d => { stdout += d.toString() })
    ps.stderr.on('data', d => { stderr += d.toString() })
    ps.on('close', code => {
      if (code !== 0 && stderr) reject(new Error(stderr.trim()))
      else resolve(stdout.trim())
    })
  })
}

// Utility: run PS as admin via confirmation dialog (elevated)
async function runPSElevated(command) {
  // Use Start-Process with RunAs for elevation
  const escaped = command.replace(/"/g, '\\"')
  return new Promise((resolve, reject) => {
    exec(
      `powershell -Command "Start-Process powershell -ArgumentList '-NoProfile -NonInteractive -ExecutionPolicy Bypass -Command \\"${escaped}\\"' -Verb RunAs -Wait"`,
      (err, stdout, stderr) => {
        if (err) reject(err)
        else resolve(stdout.trim())
      }
    )
  })
}

// ─── STOCKAGE ──────────────────────────────────────────────────────────────

ipcMain.handle('storage:scan', async () => {
  // Disk usage per drive
  const drives = await runPS(`
    Get-PSDrive -PSProvider FileSystem | Select-Object Name, Used, Free |
    ConvertTo-Json -Compress
  `)

  // Temp folder sizes
  const tempPaths = [
    os.tmpdir(),
    path.join(os.homedir(), 'AppData', 'Local', 'Temp'),
    'C:\\Windows\\Temp',
    path.join(os.homedir(), 'AppData', 'Local', 'Microsoft', 'Windows', 'INetCache'),
  ]

  const tempSizes = await Promise.all(
    tempPaths.map(async p => {
      try {
        const size = await runPS(`
          if (Test-Path '${p}') {
            (Get-ChildItem '${p}' -Recurse -File -ErrorAction SilentlyContinue |
              Measure-Object -Property Length -Sum).Sum
          } else { 0 }
        `)
        return { path: p, size: parseInt(size) || 0 }
      } catch {
        return { path: p, size: 0 }
      }
    })
  )

  // Recycle bin size
  let recycleBinSize = 0
  try {
    const rb = await runPS(`
      $shell = New-Object -ComObject Shell.Application
      $rb = $shell.Namespace(10)
      ($rb.Items() | ForEach-Object { $_.Size } | Measure-Object -Sum).Sum
    `)
    recycleBinSize = parseInt(rb) || 0
  } catch {}

  return {
    drives: JSON.parse(drives || '[]'),
    tempFolders: tempSizes,
    recycleBinSize,
  }
})

ipcMain.handle('storage:clean-temps', async (event, paths) => {
  let totalCleaned = 0
  const results = []
  for (const p of paths) {
    try {
      const before = await runPS(`
        if (Test-Path '${p}') {
          (Get-ChildItem '${p}' -Recurse -File -ErrorAction SilentlyContinue |
            Measure-Object -Property Length -Sum).Sum
        } else { 0 }
      `)
      await runPS(`
        if (Test-Path '${p}') {
          Remove-Item '${p}\\*' -Recurse -Force -ErrorAction SilentlyContinue
        }
      `)
      const cleaned = parseInt(before) || 0
      totalCleaned += cleaned
      results.push({ path: p, cleaned })
      logAction(`Cleaned temp folder: ${p} (${formatBytes(cleaned)})`)
    } catch (e) {
      results.push({ path: p, error: e.message })
    }
  }
  return { totalCleaned, results }
})

ipcMain.handle('storage:empty-recycle-bin', async () => {
  await runPS(`Clear-RecycleBin -Force -ErrorAction SilentlyContinue`)
  logAction('Emptied Recycle Bin')
  return { success: true }
})

ipcMain.handle('storage:clean-windows-update', async () => {
  const paths = [
    'C:\\Windows\\SoftwareDistribution\\Download',
    'C:\\Windows\\Installer\\$PatchCache$',
  ]
  let totalCleaned = 0
  for (const p of paths) {
    try {
      const before = await runPS(`
        if (Test-Path '${p}') {
          (Get-ChildItem '${p}' -Recurse -File -ErrorAction SilentlyContinue |
            Measure-Object -Property Length -Sum).Sum
        } else { 0 }
      `)
      await runPS(`
        Stop-Service wuauserv -Force -ErrorAction SilentlyContinue
        if (Test-Path '${p}') {
          Remove-Item '${p}\\*' -Recurse -Force -ErrorAction SilentlyContinue
        }
        Start-Service wuauserv -ErrorAction SilentlyContinue
      `)
      totalCleaned += parseInt(before) || 0
      logAction(`Cleaned Windows Update cache: ${p}`)
    } catch {}
  }
  return { totalCleaned }
})

// ─── PILOTES (DRIVERS) ─────────────────────────────────────────────────────

ipcMain.handle('drivers:scan', async () => {
  const out = await runPS(`
    Get-WmiObject Win32_PnPSignedDriver |
    Where-Object { $_.DeviceName -ne $null } |
    Select-Object DeviceName, DriverVersion, DriverDate, Manufacturer, DeviceClass, IsSigned |
    Sort-Object DeviceName |
    ConvertTo-Json -Compress
  `)
  return JSON.parse(out || '[]')
})

ipcMain.handle('drivers:scan-unsigned', async () => {
  const out = await runPS(`
    Get-WmiObject Win32_PnPSignedDriver |
    Where-Object { $_.IsSigned -eq $false -and $_.DeviceName -ne $null } |
    Select-Object DeviceName, DriverVersion, DriverDate, Manufacturer, DeviceClass |
    ConvertTo-Json -Compress
  `)
  return JSON.parse(out || '[]')
})

ipcMain.handle('drivers:open-device-manager', async () => {
  exec('devmgmt.msc')
  return { success: true }
})

// ─── DÉMARRAGE (STARTUP) ───────────────────────────────────────────────────

ipcMain.handle('startup:scan', async () => {
  const registryRun = await runPS(`
    $paths = @(
      'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run',
      'HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run',
      'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run'
    )
    $results = @()
    foreach ($p in $paths) {
      if (Test-Path $p) {
        $items = Get-ItemProperty $p
        $items.PSObject.Properties |
        Where-Object { $_.Name -notmatch '^PS' } |
        ForEach-Object {
          $results += [PSCustomObject]@{
            Name = $_.Name
            Command = $_.Value
            Location = $p
            Type = 'Registry'
          }
        }
      }
    }
    $results | ConvertTo-Json -Compress
  `)

  const startupFolder = await runPS(`
    $paths = @(
      [System.Environment]::GetFolderPath('CommonStartup'),
      [System.Environment]::GetFolderPath('Startup')
    )
    $results = @()
    foreach ($p in $paths) {
      if (Test-Path $p) {
        Get-ChildItem $p -File | ForEach-Object {
          $results += [PSCustomObject]@{
            Name = $_.BaseName
            Command = $_.FullName
            Location = $p
            Type = 'Folder'
          }
        }
      }
    }
    $results | ConvertTo-Json -Compress
  `)

  const registry = JSON.parse(registryRun || '[]')
  const folders = JSON.parse(startupFolder || '[]')
  return [...(Array.isArray(registry) ? registry : [registry]), ...(Array.isArray(folders) ? folders : [folders])]
})

ipcMain.handle('startup:disable', async (event, item) => {
  if (item.Type === 'Registry') {
    await runPS(`
      Remove-ItemProperty -Path '${item.Location}' -Name '${item.Name}' -ErrorAction SilentlyContinue
    `)
    logAction(`Disabled startup entry: ${item.Name} from ${item.Location}`)
  } else {
    const dest = item.Command + '.disabled'
    await runPS(`Rename-Item -Path '${item.Command}' -NewName '${dest}' -ErrorAction SilentlyContinue`)
    logAction(`Disabled startup file: ${item.Command}`)
  }
  return { success: true }
})

// ─── PERFORMANCE ───────────────────────────────────────────────────────────

ipcMain.handle('performance:scan', async () => {
  const [cpu, ram, processes, services] = await Promise.all([
    runPS(`(Get-WmiObject -Class Win32_Processor).LoadPercentage`),
    runPS(`
      $os = Get-WmiObject Win32_OperatingSystem
      [PSCustomObject]@{
        Total = $os.TotalVisibleMemorySize * 1KB
        Free = $os.FreePhysicalMemory * 1KB
      } | ConvertTo-Json -Compress
    `),
    runPS(`
      Get-Process | Sort-Object CPU -Descending | Select-Object -First 15 |
      Select-Object Name, Id, CPU, WorkingSet, @{N='Description';E={$_.Description}} |
      ConvertTo-Json -Compress
    `),
    runPS(`
      Get-Service | Where-Object { $_.StartType -eq 'Automatic' -and $_.Status -eq 'Running' } |
      Select-Object Name, DisplayName, Status, StartType |
      Sort-Object DisplayName |
      ConvertTo-Json -Compress
    `),
  ])

  return {
    cpuLoad: parseInt(cpu) || 0,
    ram: JSON.parse(ram || '{}'),
    topProcesses: JSON.parse(processes || '[]'),
    autoServices: JSON.parse(services || '[]'),
  }
})

ipcMain.handle('performance:kill-process', async (event, pid) => {
  await runPS(`Stop-Process -Id ${pid} -Force -ErrorAction SilentlyContinue`)
  logAction(`Killed process PID ${pid}`)
  return { success: true }
})

ipcMain.handle('performance:set-service-manual', async (event, serviceName) => {
  await runPS(`Set-Service -Name '${serviceName}' -StartupType Manual -ErrorAction SilentlyContinue`)
  logAction(`Set service to Manual: ${serviceName}`)
  return { success: true }
})

// ─── SYSTÈME ───────────────────────────────────────────────────────────────

ipcMain.handle('system:scan', async () => {
  const [os, updates, eventErrors, diskHealth] = await Promise.all([
    runPS(`
      $os = Get-WmiObject Win32_OperatingSystem
      $cs = Get-WmiObject Win32_ComputerSystem
      [PSCustomObject]@{
        Caption = $os.Caption
        Version = $os.Version
        BuildNumber = $os.BuildNumber
        Architecture = $os.OSArchitecture
        LastBoot = $os.LastBootUpTime
        Manufacturer = $cs.Manufacturer
        Model = $cs.Model
        TotalRAM = $cs.TotalPhysicalMemory
      } | ConvertTo-Json -Compress
    `),
    runPS(`
      $session = New-Object -ComObject 'Microsoft.Update.Session'
      $searcher = $session.CreateUpdateSearcher()
      $result = $searcher.Search("IsInstalled=0 and Type='Software'")
      $result.Updates.Count
    `).catch(() => 'N/A'),
    runPS(`
      Get-EventLog -LogName System -EntryType Error -Newest 20 |
      Select-Object TimeGenerated, Source, Message |
      ConvertTo-Json -Compress
    `).catch(() => '[]'),
    runPS(`
      $disk = Get-PhysicalDisk | Select-Object FriendlyName, MediaType, HealthStatus, Size
      $disk | ConvertTo-Json -Compress
    `).catch(() => '[]'),
  ])

  return {
    os: JSON.parse(os || '{}'),
    pendingUpdates: updates,
    recentErrors: JSON.parse(eventErrors || '[]'),
    diskHealth: JSON.parse(diskHealth || '[]'),
  }
})

ipcMain.handle('system:run-sfc', async () => {
  logAction('Started SFC scan')
  return new Promise((resolve) => {
    exec('powershell -Command "Start-Process cmd -ArgumentList \'/c sfc /scannow\' -Verb RunAs"', (err) => {
      resolve({ launched: true, error: err ? err.message : null })
    })
  })
})

ipcMain.handle('system:open-windows-update', async () => {
  exec('start ms-settings:windowsupdate')
  return { success: true }
})

ipcMain.handle('system:get-log', async () => {
  try {
    const content = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : ''
    return content
  } catch {
    return ''
  }
})

// ─── RÉSEAU ────────────────────────────────────────────────────────────────

ipcMain.handle('network:scan', async () => {
  const [adapters, connections, ping] = await Promise.all([
    runPS(`
      Get-NetIPConfiguration | ForEach-Object {
        [PSCustomObject]@{
          Alias = $_.InterfaceAlias
          Description = $_.InterfaceDescription
          IPv4 = if ($_.IPv4Address) { $_.IPv4Address.IPAddress } else { '' }
          IPv6 = if ($_.IPv6Address) { ($_.IPv6Address | Select-Object -First 1).IPAddress } else { '' }
          DNS = if ($_.DNSServer) { ($_.DNSServer.ServerAddresses -join ', ') } else { '' }
          Status = (Get-NetAdapter -InterfaceAlias $_.InterfaceAlias -ErrorAction SilentlyContinue).Status
          Speed = (Get-NetAdapter -InterfaceAlias $_.InterfaceAlias -ErrorAction SilentlyContinue).LinkSpeed
          MediaType = (Get-NetAdapter -InterfaceAlias $_.InterfaceAlias -ErrorAction SilentlyContinue).MediaType
        }
      } | ConvertTo-Json -Compress
    `).catch(() => '[]'),
    runPS(`
      $conns = Get-NetTCPConnection -State Established -ErrorAction SilentlyContinue |
        Where-Object { $_.RemoteAddress -ne '0.0.0.0' -and $_.RemoteAddress -ne '::' } |
        Select-Object LocalAddress, LocalPort, RemoteAddress, RemotePort, State, OwningProcess
      $procs = @{}
      Get-Process | ForEach-Object { $procs[$_.Id] = $_.Name }
      $conns | ForEach-Object {
        $_ | Add-Member -NotePropertyName ProcessName -NotePropertyValue ($procs[$_.OwningProcess] ?? 'System') -PassThru
      } | Select-Object -First 50 | ConvertTo-Json -Compress
    `).catch(() => '[]'),
    runPS(`
      $result = Test-Connection -ComputerName 8.8.8.8 -Count 3 -ErrorAction SilentlyContinue
      if ($result) { [math]::Round(($result | Measure-Object -Property ResponseTime -Average).Average) }
      else { -1 }
    `).catch(() => '-1'),
  ])

  const adaptersParsed = JSON.parse(adapters || '[]')
  return {
    adapters: Array.isArray(adaptersParsed) ? adaptersParsed : adaptersParsed ? [adaptersParsed] : [],
    connections: JSON.parse(connections || '[]'),
    ping: parseInt(ping) || -1,
  }
})

ipcMain.handle('network:open-settings', async () => {
  exec('start ms-settings:network')
  return { success: true }
})

ipcMain.handle('security:open-defender', async () => {
  exec('start windowsdefender:')
  return { success: true }
})

// ─── SÉCURITÉ ──────────────────────────────────────────────────────────────

ipcMain.handle('security:scan', async () => {
  const [defender, firewall, uac, updates] = await Promise.all([
    runPS(`
      $s = Get-MpComputerStatus -ErrorAction SilentlyContinue
      if ($s) {
        [PSCustomObject]@{
          AMServiceEnabled = $s.AMServiceEnabled
          AntivirusEnabled = $s.AntivirusEnabled
          RealTimeProtectionEnabled = $s.RealTimeProtectionEnabled
          AntivirusSignatureLastUpdated = $s.AntivirusSignatureLastUpdated
          LastFullScanTime = $s.LastFullScanTime
          LastQuickScanTime = $s.LastQuickScanTime
          QuickScanAge = $s.QuickScanAge
          AntivirusSignatureAge = $s.AntivirusSignatureAge
        } | ConvertTo-Json -Compress
      } else { '{}' }
    `).catch(() => '{}'),
    runPS(`
      Get-NetFirewallProfile | Select-Object Name, Enabled | ConvertTo-Json -Compress
    `).catch(() => '[]'),
    runPS(`
      (Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System' -ErrorAction SilentlyContinue).EnableLUA
    `).catch(() => '1'),
    runPS(`
      $session = New-Object -ComObject 'Microsoft.Update.Session' -ErrorAction SilentlyContinue
      if ($session) {
        $s = $session.CreateUpdateSearcher()
        $r = $s.Search("IsInstalled=0 and Type='Software'")
        $r.Updates.Count
      } else { 0 }
    `).catch(() => '0'),
  ])

  return {
    defender: JSON.parse(defender || '{}'),
    firewall: JSON.parse(firewall || '[]'),
    uacEnabled: parseInt(uac) === 1,
    pendingUpdates: parseInt(updates) || 0,
  }
})

// ─── DASHBOARD ─────────────────────────────────────────────────────────────

ipcMain.handle('dashboard:scan', async () => {
  const [drives, ram, cpu, startupCount, unsignedCount, updates, diskHealth] = await Promise.all([
    runPS(`Get-PSDrive -PSProvider FileSystem | Select-Object Name, Used, Free | ConvertTo-Json -Compress`).catch(() => '[]'),
    runPS(`$os = Get-WmiObject Win32_OperatingSystem; [PSCustomObject]@{ Total = $os.TotalVisibleMemorySize * 1KB; Free = $os.FreePhysicalMemory * 1KB } | ConvertTo-Json -Compress`).catch(() => '{}'),
    runPS(`(Get-WmiObject -Class Win32_Processor).LoadPercentage`).catch(() => '0'),
    runPS(`
      $count = 0
      @('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run','HKCU:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run') | ForEach-Object {
        if (Test-Path $_) { $count += (Get-ItemProperty $_).PSObject.Properties.Where({$_.Name -notmatch '^PS'}).Count }
      }
      $count
    `).catch(() => '0'),
    runPS(`(Get-WmiObject Win32_PnPSignedDriver | Where-Object { $_.IsSigned -eq $false -and $_.DeviceName -ne $null }).Count`).catch(() => '0'),
    runPS(`$s=(New-Object -ComObject 'Microsoft.Update.Session' -ErrorAction SilentlyContinue)?.CreateUpdateSearcher()?.Search("IsInstalled=0 and Type='Software'").Updates.Count; $s`).catch(() => '0'),
    runPS(`Get-PhysicalDisk | Select-Object FriendlyName, HealthStatus | ConvertTo-Json -Compress`).catch(() => '[]'),
  ])

  return {
    drives: JSON.parse(drives || '[]'),
    ram: JSON.parse(ram || '{}'),
    cpu: parseInt(cpu) || 0,
    startupCount: parseInt(startupCount) || 0,
    unsignedDrivers: parseInt(unsignedCount) || 0,
    pendingUpdates: parseInt(updates) || 0,
    diskHealth: JSON.parse(diskHealth || '[]'),
  }
})

ipcMain.handle('dashboard:get-history', async () => {
  try {
    if (fs.existsSync(historyFile)) return JSON.parse(fs.readFileSync(historyFile, 'utf8'))
    return []
  } catch { return [] }
})

ipcMain.handle('dashboard:save-scan', async (event, entry) => {
  try {
    let history = []
    if (fs.existsSync(historyFile)) history = JSON.parse(fs.readFileSync(historyFile, 'utf8'))
    history.unshift(entry)
    if (history.length > 10) history = history.slice(0, 10)
    fs.writeFileSync(historyFile, JSON.stringify(history, null, 2), 'utf8')
    return { success: true }
  } catch (e) { return { error: e.message } }
})

// ─── BOOST MODE ────────────────────────────────────────────────────────────

ipcMain.handle('performance:boost-mode', async (event, pidsToKill) => {
  // Kill unnecessary processes
  for (const pid of (pidsToKill || [])) {
    try {
      await runPS(`Stop-Process -Id ${pid} -Force -ErrorAction SilentlyContinue`)
      logAction(`[BOOST] Killed PID ${pid}`)
    } catch {}
  }
  // Set high-performance power plan
  try {
    await runPS(`powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c`)
    logAction('[BOOST] Set power plan: High Performance')
  } catch {}
  // Disable Focus Assist notifications
  try {
    await runPS(`Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings' -Name 'NOC_GLOBAL_SETTING_ALLOW_TOASTS_ABOVE_LOCK' -Value 0 -Force -ErrorAction SilentlyContinue`)
    logAction('[BOOST] Disabled notification toasts')
  } catch {}
  return { success: true }
})

// ─── SCAN GLOBAL ───────────────────────────────────────────────────────────

ipcMain.handle('app:scan-all', async () => {
  return { triggered: true }
})

// ─── APPLICATIONS ──────────────────────────────────────────────────────────

ipcMain.handle('apps:scan', async () => {
  const out = await runPS(`
    $sixMonthsAgo = (Get-Date).AddMonths(-6)
    $paths = @(
      'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
      'HKLM:\\Software\\Wow6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*',
      'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
    )
    Get-ItemProperty $paths -ErrorAction SilentlyContinue |
    Where-Object { $_.DisplayName -ne $null -and $_.DisplayName -ne '' -and $_.SystemComponent -ne 1 -and $_.ReleaseType -eq $null } |
    ForEach-Object {
      $installDateStr = $_.InstallDate
      $installDate = $null
      if ($installDateStr -match '^(\\d{4})(\\d{2})(\\d{2})$') {
        $installDate = [datetime]::ParseExact($installDateStr, 'yyyyMMdd', $null)
      }
      $unused = $installDate -and $installDate -lt $sixMonthsAgo
      [PSCustomObject]@{
        name = $_.DisplayName
        version = $_.DisplayVersion
        publisher = $_.Publisher
        installDate = if ($installDate) { $installDate.ToString('o') } else { $null }
        size = if ($_.EstimatedSize) { [long]$_.EstimatedSize * 1024 } else { 0 }
        uninstallString = $_.UninstallString
        unused = [bool]$unused
      }
    } |
    Sort-Object name |
    ConvertTo-Json -Compress
  `)
  const arr = JSON.parse(out || '[]')
  return Array.isArray(arr) ? arr : arr ? [arr] : []
})

ipcMain.handle('apps:uninstall', async (event, app) => {
  const uninstallStr = app.uninstallString || app.UninstallString
  if (!uninstallStr) throw new Error('Aucune commande de désinstallation disponible')
  const cmd = uninstallStr.trim()
  const appName = app.name || app.DisplayName || ''
  logAction(`[APPS] Uninstall launched: ${appName}`)
  return new Promise((resolve) => {
    exec(cmd, (err) => resolve({ launched: true, error: err?.message }))
  })
})

ipcMain.handle('apps:open-programs', async () => {
  exec('start ms-settings:appsfeatures')
  return { success: true }
})

// ─── GAMING ────────────────────────────────────────────────────────────────

ipcMain.handle('gaming:detect-games', async () => {
  const out = await runPS(`
    $games = @()
    # Steam
    $steamPaths = @('C:\\Program Files (x86)\\Steam\\steamapps', 'C:\\Program Files\\Steam\\steamapps')
    foreach ($steamPath in $steamPaths) {
      if (Test-Path $steamPath) {
        Get-ChildItem "$steamPath\\appmanifest_*.acf" -ErrorAction SilentlyContinue | ForEach-Object {
          $c = Get-Content $_.FullName -Raw -ErrorAction SilentlyContinue
          $name = if ($c -match '"name"\\s+"([^"]+)"') { $Matches[1] } else { $null }
          $dir  = if ($c -match '"installdir"\\s+"([^"]+)"') { $Matches[1] } else { $null }
          $size = if ($c -match '"SizeOnDisk"\\s+"([^"]+)"') { [long]$Matches[1] } else { 0 }
          $lastUpdated = if ($c -match '"LastUpdated"\\s+"([^"]+)"') { [DateTimeOffset]::FromUnixTimeSeconds([long]$Matches[1]).DateTime } else { $null }
          if ($name) {
            $games += [PSCustomObject]@{ Name=$name; Launcher='Steam'; SizeBytes=$size; LastPlayed=$lastUpdated; Path="$steamPath\\common\\$dir" }
          }
        }
      }
    }
    # Epic Games
    $epicPath = 'C:\\ProgramData\\Epic\\EpicGamesLauncher\\Data\\Manifests'
    if (Test-Path $epicPath) {
      Get-ChildItem "$epicPath\\*.item" -ErrorAction SilentlyContinue | ForEach-Object {
        try {
          $j = Get-Content $_.FullName -Raw | ConvertFrom-Json
          if ($j.DisplayName) {
            $p = $j.InstallLocation
            $lastMod = if ($p -and (Test-Path $p)) { (Get-Item $p -ErrorAction SilentlyContinue).LastWriteTime } else { $null }
            $size = if ($j.InstallSize) { $j.InstallSize } else { 0 }
            $games += [PSCustomObject]@{ Name=$j.DisplayName; Launcher='Epic Games'; SizeBytes=$size; LastPlayed=$lastMod; Path=$p }
          }
        } catch {}
      }
    }
    # GOG
    $gogKey = 'HKLM:\\SOFTWARE\\WOW6432Node\\GOG.com\\Games'
    if (Test-Path $gogKey) {
      Get-ChildItem $gogKey -ErrorAction SilentlyContinue | ForEach-Object {
        $item = Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue
        if ($item -and $item.GAMENAME) {
          $p = $item.PATH
          $lastMod = if ($p -and (Test-Path $p)) { (Get-Item $p -ErrorAction SilentlyContinue).LastWriteTime } else { $null }
          $games += [PSCustomObject]@{ Name=$item.GAMENAME; Launcher='GOG'; SizeBytes=0; LastPlayed=$lastMod; Path=$p }
        }
      }
    }
    # Xbox Game Pass (C:\XboxGames - répertoire par défaut)
    $xboxPath = 'C:\\XboxGames'
    if (Test-Path $xboxPath) {
      Get-ChildItem $xboxPath -Directory -ErrorAction SilentlyContinue | ForEach-Object {
        $lastMod = $_.LastWriteTime
        $games += [PSCustomObject]@{ Name=$_.Name; Launcher='Xbox'; SizeBytes=0; LastPlayed=$lastMod; Path=$_.FullName }
      }
    }
    # Minecraft Java Edition
    $mcJavaPath = "$env:APPDATA\\.minecraft"
    if (Test-Path $mcJavaPath) {
      $lastMod = (Get-Item $mcJavaPath -ErrorAction SilentlyContinue).LastWriteTime
      $games += [PSCustomObject]@{ Name='Minecraft Java Edition'; Launcher='Minecraft'; SizeBytes=0; LastPlayed=$lastMod; Path=$mcJavaPath }
    }
    # Minecraft Bedrock (Microsoft Store)
    try {
      $mcBedrock = Get-AppxPackage -Name 'Microsoft.MinecraftUWP' -ErrorAction SilentlyContinue
      if ($mcBedrock) {
        $games += [PSCustomObject]@{ Name='Minecraft Bedrock Edition'; Launcher='Minecraft'; SizeBytes=0; LastPlayed=$null; Path=$mcBedrock.InstallLocation }
      }
    } catch {}
    # Battle.net (Blizzard)
    $bnetKey = 'HKLM:\\SOFTWARE\\WOW6432Node\\Blizzard Entertainment'
    if (Test-Path $bnetKey) {
      Get-ChildItem $bnetKey -ErrorAction SilentlyContinue | ForEach-Object {
        try {
          $item = Get-ItemProperty $_.PSPath -ErrorAction SilentlyContinue
          $gameName = $_.PSChildName
          $installPath = $item.InstallPath
          if ($installPath -and (Test-Path $installPath) -and $gameName -ne 'Battle.net') {
            $lastMod = (Get-Item $installPath -ErrorAction SilentlyContinue).LastWriteTime
            $games += [PSCustomObject]@{ Name=$gameName; Launcher='Battle.net'; SizeBytes=0; LastPlayed=$lastMod; Path=$installPath }
          }
        } catch {}
      }
    }
    $games | ConvertTo-Json -Compress
  `).catch(() => '[]')
  const arr = JSON.parse(out || '[]')
  const normalized = (Array.isArray(arr) ? arr : arr ? [arr] : []).map(g => ({
    name: g.Name || g.name || '',
    launcher: (() => { const l = (g.Launcher || g.launcher || '').toLowerCase(); if (l.includes('steam')) return 'steam'; if (l.includes('epic')) return 'epic'; if (l.includes('gog')) return 'gog'; if (l.includes('xbox') || l.includes('microsoft')) return 'xbox'; if (l.includes('minecraft')) return 'minecraft'; if (l.includes('battle') || l.includes('blizzard')) return 'battlenet'; if (l.includes('ea') || l.includes('origin')) return 'ea'; return l })(),
    size: g.SizeBytes || g.size || 0,
    lastPlayed: g.LastPlayed || g.lastPlayed || null,
    path: g.Path || g.path || '',
  }))
  return normalized
})

ipcMain.handle('gaming:scan', async () => {
  const [processes, powerPlan] = await Promise.all([
    runPS(`
      Get-Process | Select-Object Name, Id, CPU, WorkingSet |
      Sort-Object CPU -Descending |
      ConvertTo-Json -Compress
    `).catch(() => '[]'),
    runPS(`
      $active = (powercfg /getactivescheme)
      $active -match 'GUID: ([a-f0-9-]+).*\\((.+)\\)' | Out-Null
      [PSCustomObject]@{ GUID = $Matches[1]; Name = $Matches[2] } | ConvertTo-Json -Compress
    `).catch(() => '{}'),
  ])
  return {
    processes: JSON.parse(processes || '[]'),
    powerPlan: JSON.parse(powerPlan || '{}'),
  }
})

ipcMain.handle('gaming:optimize', async () => {
  await runPS(`powercfg -setactive 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c`)
  await runPS(`Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\GameDVR' -Name 'AppCaptureEnabled' -Value 0 -Force -ErrorAction SilentlyContinue`)
  await runPS(`Set-ItemProperty -Path 'HKCU:\\System\\GameConfigStore' -Name 'GameDVR_Enabled' -Value 0 -Force -ErrorAction SilentlyContinue`)
  logAction('[GAMING] Applied gaming optimizations')
  return { success: true }
})

ipcMain.handle('gaming:restore', async () => {
  await runPS(`powercfg -setactive 381b4222-f694-41f0-9685-ff5bb260df2e`)
  logAction('[GAMING] Restored balanced power plan')
  return { success: true }
})

// ─── DOUBLONS ──────────────────────────────────────────────────────────────

ipcMain.handle('duplicates:pick-folder', async () => {
  const win = BrowserWindow.getFocusedWindow()
  const result = await dialog.showOpenDialog(win, { properties: ['openDirectory'], title: 'Choisir un dossier à analyser' })
  return result.canceled ? null : result.filePaths[0]
})

ipcMain.handle('duplicates:scan', async (event, folderPath) => {
  const out = await runPS(`
    $files = Get-ChildItem -Path '${folderPath}' -Recurse -File -ErrorAction SilentlyContinue
    $groups = $files | Group-Object Length | Where-Object { $_.Count -gt 1 }
    $results = @()
    foreach ($g in $groups) {
      $byHash = $g.Group | ForEach-Object {
        $h = (Get-FileHash $_.FullName -Algorithm MD5 -ErrorAction SilentlyContinue).Hash
        [PSCustomObject]@{ Hash=$h; Path=$_.FullName; Size=$_.Length; Name=$_.Name; Modified=$_.LastWriteTime }
      } | Where-Object { $_.Hash } | Group-Object Hash | Where-Object { $_.Count -gt 1 }
      foreach ($dup in $byHash) {
        $results += [PSCustomObject]@{
          hash = $dup.Name
          files = @($dup.Group | Select-Object Path, Size, Name, Modified)
        }
      }
    }
    $results | ConvertTo-Json -Depth 4 -Compress
  `)
  const arr = JSON.parse(out || '[]')
  const groups = (Array.isArray(arr) ? arr : arr ? [arr] : []).map(g => {
    const files = Array.isArray(g.files) ? g.files : []
    const normalized = files.map(f => ({
      path: f.Path || f.path || '',
      size: f.Size || f.size || 0,
      name: f.Name || f.name || '',
      created: f.Modified || f.modified || null,
    })).sort((a, b) => new Date(b.created || 0) - new Date(a.created || 0))
    return {
      hash: g.hash,
      size: normalized[0]?.size || 0,
      files: normalized,
    }
  }).filter(g => g.files.length > 1)
  return groups
})

ipcMain.handle('duplicates:delete', async (event, paths) => {
  let deleted = 0
  let freed = 0
  for (const p of paths) {
    try {
      const stat = fs.statSync(p)
      freed += stat.size
      fs.unlinkSync(p)
      deleted++
      logAction(`Deleted duplicate: ${p}`)
    } catch {}
  }
  return { deleted, freed }
})

// ─── THERMIQUE ─────────────────────────────────────────────────────────────

ipcMain.handle('thermal:scan', async () => {
  const [zonesRaw, fansRaw] = await Promise.all([
    runPS(`
      $zones = @()
      $source = 'wmi'
      try {
        $t = Get-WmiObject MSAcpi_ThermalZoneTemperature -Namespace root/wmi -ErrorAction Stop
        @($t) | ForEach-Object {
          $zones += [PSCustomObject]@{ InstanceName=$_.InstanceName; TempCelsius=[Math]::Round(($_.CurrentTemperature/10)-273.15,1); Source='wmi' }
        }
      } catch {}
      if ($zones.Count -eq 0) {
        try {
          $pf = Get-WmiObject Win32_PerfFormattedData_Counters_ThermalZoneInformation -ErrorAction Stop
          @($pf) | ForEach-Object {
            if ($_.Temperature -gt 273) {
              $zones += [PSCustomObject]@{ InstanceName=$_.Name; TempCelsius=[Math]::Round($_.Temperature - 273.15, 1); Source='perf' }
            }
          }
        } catch {}
      }
      if ($zones.Count -gt 0) { $zones | ConvertTo-Json -Compress } else { '[]' }
    `).catch(() => '[]'),
    runPS(`
      try {
        $fans = Get-WmiObject Win32_Fan -ErrorAction Stop
        if ($fans) { $fans | Select-Object Name, @{N='rpm';E={$_.DesiredSpeed}} | ConvertTo-Json -Compress } else { '[]' }
      } catch { '[]' }
    `).catch(() => '[]'),
  ])
  const zones = JSON.parse(zonesRaw || '[]')
  const zonesArr = Array.isArray(zones) ? zones : zones ? [zones] : []
  const fromPerf = zonesArr.length > 0 && zonesArr.every(z => z.Source === 'perf')
  // Only map to CPU/GPU when using reliable WMI source
  let cpuTemp = null
  let gpuTemp = null
  if (!fromPerf) {
    zonesArr.forEach(z => {
      const name = (z.InstanceName || '').toLowerCase()
      const t = z.TempCelsius
      if (t == null || t <= 0 || t > 150) return
      if (name.includes('cpu') || name.includes('processor') || name.includes('tz000') || name.includes('acpi')) {
        if (cpuTemp === null || t > cpuTemp) cpuTemp = t
      } else if (name.includes('gpu') || name.includes('video') || name.includes('vga') || name.includes('tz001')) {
        if (gpuTemp === null) gpuTemp = t
      } else if (cpuTemp === null) {
        cpuTemp = t
      }
    })
  }
  const fansArr = JSON.parse(fansRaw || '[]')
  return {
    cpuTemp,
    gpuTemp,
    fans: Array.isArray(fansArr) ? fansArr : fansArr ? [fansArr] : [],
    zones: zonesArr,
    limitedData: fromPerf,
  }
})

// ─── ALIMENTATION ──────────────────────────────────────────────────────────

ipcMain.handle('power:scan', async () => {
  const [plansRaw, activeRaw, sleepRaw] = await Promise.all([
    runPS(`
      $out = @()
      powercfg /list | ForEach-Object {
        if ($_ -match 'GUID: ([a-f0-9\\-]+)\\s+\\((.+?)\\)') {
          $out += [PSCustomObject]@{ guid = $Matches[1].Trim(); name = $Matches[2].Trim() }
        }
      }
      $out | ConvertTo-Json -Compress
    `).catch(() => '[]'),
    runPS(`
      $a = powercfg /getactivescheme
      if ($a -match 'GUID: ([a-f0-9\\-]+)') { $Matches[1].Trim() } else { '' }
    `).catch(() => ''),
    runPS(`
      function getIdx($sub, $set) {
        $q = powercfg /query SCHEME_CURRENT $sub $set 2>$null | Select-String 'Current AC Power Setting Index'
        if ($q -and "$q" -match '0x([0-9a-fA-F]+)') { [Convert]::ToInt64($Matches[1],16) / 60 } else { $null }
      }
      $dcQ = powercfg /query SCHEME_CURRENT SUB_SLEEP STANDBYIDLE 2>$null | Select-String 'Current DC Power Setting Index'
      [PSCustomObject]@{
        monitorAC  = getIdx 'SUB_VIDEO' 'VIDEOIDLE'
        monitorDC  = $null
        standbyAC  = getIdx 'SUB_SLEEP' 'STANDBYIDLE'
        standbyDC  = if ($dcQ -and "$dcQ" -match '0x([0-9a-fA-F]+)') { [Convert]::ToInt64($Matches[1],16) / 60 } else { $null }
      } | ConvertTo-Json -Compress
    `).catch(() => '{}'),
  ])
  const plansArr = JSON.parse(plansRaw || '[]')
  return {
    plans: Array.isArray(plansArr) ? plansArr : plansArr ? [plansArr] : [],
    activePlan: activeRaw.trim(),
    sleepSettings: JSON.parse(sleepRaw || '{}'),
  }
})

ipcMain.handle('power:set-sleep-setting', async (event, setting, value) => {
  const minutes = parseInt(value) || 0
  const seconds = minutes * 60
  const setMap = {
    'monitor-ac':  ['SUB_VIDEO', 'VIDEOIDLE',    'AC'],
    'monitor-dc':  ['SUB_VIDEO', 'VIDEOIDLE',    'DC'],
    'standby-ac':  ['SUB_SLEEP', 'STANDBYIDLE',  'AC'],
    'standby-dc':  ['SUB_SLEEP', 'STANDBYIDLE',  'DC'],
  }
  const m = setMap[setting]
  if (!m) throw new Error('Unknown setting: ' + setting)
  const flag = m[2] === 'AC' ? '/setacvalueindex' : '/setdcvalueindex'
  await runPS(`powercfg ${flag} SCHEME_CURRENT ${m[0]} ${m[1]} ${seconds}; powercfg /setactive SCHEME_CURRENT`)
  logAction(`[POWER] Set ${setting} to ${minutes} min`)
  return { success: true }
})

ipcMain.handle('power:set-plan', async (event, guid) => {
  await runPS(`powercfg -setactive ${guid}`)
  logAction(`[POWER] Activated plan: ${guid}`)
  return { success: true }
})

ipcMain.handle('power:open-settings', async () => {
  exec('start ms-settings:powersleep')
  return { success: true }
})

// ─── BATTERIE ──────────────────────────────────────────────────────────────

ipcMain.handle('battery:scan', async () => {
  const out = await runPS(`
    $b = Get-WmiObject Win32_Battery -ErrorAction SilentlyContinue
    if (-not $b) { '{"isLaptop":false}'; return }
    $bDetails = Get-WmiObject -Namespace root/wmi -Class BatteryStatus -ErrorAction SilentlyContinue | Select-Object -First 1
    $bFull = Get-WmiObject -Namespace root/wmi -Class BatteryFullChargedCapacity -ErrorAction SilentlyContinue | Select-Object -First 1
    $bCycle = Get-WmiObject -Namespace root/wmi -Class BatteryCycleCount -ErrorAction SilentlyContinue | Select-Object -First 1
    $bStatic = Get-WmiObject -Namespace root/wmi -Class BatteryStaticData -ErrorAction SilentlyContinue | Select-Object -First 1
    $charge = if ($b.EstimatedChargeRemaining) { [int]$b.EstimatedChargeRemaining } else { $null }
    $designCap = if ($bStatic) { [int]$bStatic.DesignedCapacity } else { $null }
    $fullCap = if ($bFull) { [int]$bFull.FullChargedCapacity } else { $null }
    $health = if ($designCap -and $fullCap -and $designCap -gt 0) { [Math]::Round($fullCap * 100 / $designCap) } else { $null }
    $statusMap = @{ 1='Other'; 2='Unknown'; 3='Fully Charged'; 4='Low'; 5='Critical'; 6='Charging'; 7='Charging and High'; 8='Charging and Low'; 9='Charging and Critical'; 10='Undefined'; 11='Partially Charged' }
    $status = if ($bDetails) { if ($bDetails.Charging) { 'Charging' } elseif ($bDetails.Discharging) { 'Discharging' } else { 'Full' } } else { 'Unknown' }
    [PSCustomObject]@{
      isLaptop = $true
      chargeLevel = $charge
      status = $status
      healthPct = $health
      designCapacity = $designCap
      fullChargeCapacity = $fullCap
      cycles = if ($bCycle) { [int]$bCycle.CycleCount } else { $null }
      voltage = if ($bDetails) { [int]$bDetails.Voltage } else { $null }
    } | ConvertTo-Json -Compress
  `).catch(() => '{"isLaptop":false}')
  try { return JSON.parse(out) } catch { return { isLaptop: false } }
})

// ─── ÉCRANS ────────────────────────────────────────────────────────────────

ipcMain.handle('display:scan', async () => {
  const raw = await runPS(`
    $displays = @()
    Get-WmiObject Win32_VideoController | ForEach-Object {
      $gpu = $_
      $cW = [int]$gpu.CurrentHorizontalResolution
      $cH = [int]$gpu.CurrentVerticalResolution
      $cR = [int]$gpu.CurrentRefreshRate
      $mR = [int]$gpu.MaxRefreshRate
      $mW = 0; $mH = 0
      if ($gpu.VideoModeDescription -match '(\\d+) x (\\d+)') {
        $modeW = [int]$Matches[1]; $modeH = [int]$Matches[2]
      }
      # Try to get native from monitor
      $mon = Get-WmiObject Win32_DesktopMonitor -ErrorAction SilentlyContinue | Select-Object -First 1
      $nW = if ($mon -and $mon.ScreenWidth) { [int]$mon.ScreenWidth } else { 0 }
      $nH = if ($mon -and $mon.ScreenHeight) { [int]$mon.ScreenHeight } else { 0 }
      $displays += [PSCustomObject]@{
        name = $gpu.Name
        deviceId = $gpu.PNPDeviceID
        currentResolution = if ($cW -gt 0) { "$cW x $cH" } else { $null }
        nativeResolution = if ($nW -gt 0) { "$nW x $nH" } else { $null }
        currentRefresh = if ($cR -gt 0) { $cR } else { $null }
        maxRefresh = if ($mR -gt 0) { $mR } else { $null }
        driver = $gpu.DriverVersion
        bits = $null
        resolutionMismatch = if ($nW -gt 0 -and $cW -gt 0 -and ($cW -ne $nW -or $cH -ne $nH)) { $true } else { $false }
        refreshMismatch = if ($mR -gt 0 -and $cR -gt 0 -and $cR -lt $mR) { $true } else { $false }
      }
    }
    $displays | ConvertTo-Json -Compress
  `).catch(() => '[]')
  const arr = JSON.parse(raw || '[]')
  return Array.isArray(arr) ? arr : arr ? [arr] : []
})

ipcMain.handle('display:open-settings', async () => {
  exec('start ms-settings:display')
  return { success: true }
})

// ─── PLANIFICATEUR ─────────────────────────────────────────────────────────

const schedulerFile = path.join(app.getPath('userData'), 'scheduler.json')
const schedulerHistoryFile = path.join(app.getPath('userData'), 'scheduler-history.json')

ipcMain.handle('scheduler:get', async () => {
  try {
    const tasks = fs.existsSync(schedulerFile) ? JSON.parse(fs.readFileSync(schedulerFile, 'utf8')) : []
    const history = fs.existsSync(schedulerHistoryFile) ? JSON.parse(fs.readFileSync(schedulerHistoryFile, 'utf8')) : []
    return { tasks: Array.isArray(tasks) ? tasks : [], history: Array.isArray(history) ? history : [] }
  } catch { return { tasks: [], history: [] } }
})

ipcMain.handle('scheduler:save', async (event, tasks) => {
  fs.writeFileSync(schedulerFile, JSON.stringify(tasks, null, 2), 'utf8')
  return { success: true }
})

ipcMain.handle('scheduler:delete', async (event, taskId) => {
  try {
    const tasks = fs.existsSync(schedulerFile) ? JSON.parse(fs.readFileSync(schedulerFile, 'utf8')) : []
    const updated = Array.isArray(tasks) ? tasks.filter(t => t.id !== taskId) : []
    fs.writeFileSync(schedulerFile, JSON.stringify(updated, null, 2), 'utf8')
    await runPS(`schtasks /delete /tn "WinCleaner_${taskId}" /f 2>$null`).catch(() => {})
    logAction(`[SCHEDULER] Deleted task: ${taskId}`)
    return { success: true }
  } catch (e) { return { success: false, error: e.message } }
})

ipcMain.handle('scheduler:run-task', async (event, task) => {
  const label = task.type || task.name || 'unknown'
  logAction(`[SCHEDULER] Running task: ${label}`)
  let message = 'Terminé'
  try {
    if (task.type === 'clean-temps') {
      const tmpPaths = [os.tmpdir(), path.join(os.homedir(), 'AppData', 'Local', 'Temp'), 'C:\\Windows\\Temp']
      for (const p of tmpPaths) {
        await runPS(`if (Test-Path '${p}') { Remove-Item '${p}\\*' -Recurse -Force -ErrorAction SilentlyContinue }`).catch(() => {})
      }
      message = 'Fichiers temporaires nettoyés'
    } else if (task.type === 'full-scan') {
      message = 'Scan complet effectué'
    }
    // Save history entry
    const history = fs.existsSync(schedulerHistoryFile) ? JSON.parse(fs.readFileSync(schedulerHistoryFile, 'utf8')) : []
    history.unshift({ type: task.type, date: new Date().toISOString(), success: true, message })
    fs.writeFileSync(schedulerHistoryFile, JSON.stringify(history.slice(0, 50), null, 2), 'utf8')
    logAction(`[SCHEDULER] Task completed: ${label}`)
    return { success: true, message }
  } catch (e) {
    const history = fs.existsSync(schedulerHistoryFile) ? JSON.parse(fs.readFileSync(schedulerHistoryFile, 'utf8')) : []
    history.unshift({ type: task.type, date: new Date().toISOString(), success: false, message: e.message })
    fs.writeFileSync(schedulerHistoryFile, JSON.stringify(history.slice(0, 50), null, 2), 'utf8')
    throw e
  }
})

// ─── EXPORT PDF ────────────────────────────────────────────────────────────

ipcMain.handle('export:pdf', async () => {
  const win = BrowserWindow.getFocusedWindow()
  const savePath = dialog.showSaveDialogSync(win, {
    defaultPath: `wincleaner-rapport-${new Date().toISOString().slice(0,10)}.pdf`,
    filters: [{ name: 'PDF', extensions: ['pdf'] }],
    title: 'Exporter le rapport PDF',
  })
  if (!savePath) return { cancelled: true }
  const data = await win.webContents.printToPDF({
    printBackground: true,
    landscape: false,
    pageSize: 'A4',
    margins: { top: 0.5, bottom: 0.5, left: 0.5, right: 0.5 },
  })
  fs.writeFileSync(savePath, data)
  logAction(`[EXPORT] PDF saved: ${savePath}`)
  return { success: true, path: savePath }
})

// ─── SETTINGS ──────────────────────────────────────────────────────────────

const settingsFile = path.join(app.getPath('userData'), 'settings.json')

ipcMain.handle('settings:get', async () => {
  try {
    if (fs.existsSync(settingsFile)) return JSON.parse(fs.readFileSync(settingsFile, 'utf8'))
    return {}
  } catch { return {} }
})

ipcMain.handle('settings:save', async (event, data) => {
  let current = {}
  try { if (fs.existsSync(settingsFile)) current = JSON.parse(fs.readFileSync(settingsFile, 'utf8')) } catch {}
  fs.writeFileSync(settingsFile, JSON.stringify({ ...current, ...data }, null, 2), 'utf8')
  return { success: true }
})

// ─── DIALOG CONFIRMATION ───────────────────────────────────────────────────

ipcMain.handle('dialog:confirm', async (event, { title, message }) => {
  const win = BrowserWindow.getFocusedWindow()
  const result = await dialog.showMessageBox(win, {
    type: 'warning',
    buttons: ['Annuler', 'Confirmer'],
    defaultId: 1,
    cancelId: 0,
    title,
    message,
  })
  return result.response === 1
})

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB'
  return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB'
}
