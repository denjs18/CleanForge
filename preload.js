const { contextBridge, ipcRenderer } = require('electron')

const invoke = (channel, ...args) => ipcRenderer.invoke(channel, ...args)

contextBridge.exposeInMainWorld('api', {
  // Storage
  storagesScan: () => invoke('storage:scan'),
  storageCleanTemps: (paths) => invoke('storage:clean-temps', paths),
  storageEmptyRecycleBin: () => invoke('storage:empty-recycle-bin'),
  storageCleanWindowsUpdate: () => invoke('storage:clean-windows-update'),

  // Drivers
  driversScan: () => invoke('drivers:scan'),
  driversUnsigned: () => invoke('drivers:scan-unsigned'),
  driversOpenDevMgr: () => invoke('drivers:open-device-manager'),

  // Startup
  startupScan: () => invoke('startup:scan'),
  startupDisable: (item) => invoke('startup:disable', item),

  // Performance
  performanceScan: () => invoke('performance:scan'),
  performanceKillProcess: (pid) => invoke('performance:kill-process', pid),
  performanceSetServiceManual: (name) => invoke('performance:set-service-manual', name),

  // System
  systemScan: () => invoke('system:scan'),
  systemRunSfc: () => invoke('system:run-sfc'),
  systemOpenUpdates: () => invoke('system:open-windows-update'),
  systemGetLog: () => invoke('system:get-log'),

  // Network
  networkScan: () => invoke('network:scan'),
  networkOpenSettings: () => invoke('network:open-settings'),

  // Security
  securityScan: () => invoke('security:scan'),
  securityOpenDefender: () => invoke('security:open-defender'),

  // Dashboard
  dashboardScan: () => invoke('dashboard:scan'),
  dashboardGetHistory: () => invoke('dashboard:get-history'),
  dashboardSaveScan: (entry) => invoke('dashboard:save-scan', entry),

  // Boost mode
  performanceBoost: (pids) => invoke('performance:boost-mode', pids),

  // Apps manager
  appsScan: () => invoke('apps:scan'),
  appsUninstall: (app) => invoke('apps:uninstall', app),
  appsOpenPrograms: () => invoke('apps:open-programs'),

  // Gaming
  gamingDetectGames: () => invoke('gaming:detect-games'),
  gamingScan: () => invoke('gaming:scan'),
  gamingOptimize: () => invoke('gaming:optimize'),
  gamingRestore: () => invoke('gaming:restore'),

  // Duplicates
  duplicatesPickFolder: () => invoke('duplicates:pick-folder'),
  duplicatesScan: (path) => invoke('duplicates:scan', path),
  duplicatesDelete: (paths) => invoke('duplicates:delete', paths),

  // Thermal
  thermalScan: () => invoke('thermal:scan'),

  // Power
  powerScan: () => invoke('power:scan'),
  powerSetPlan: (guid) => invoke('power:set-plan', guid),
  powerSetSleepSetting: (setting, value) => invoke('power:set-sleep-setting', setting, value),
  powerOpenSettings: () => invoke('power:open-settings'),

  // Battery
  batteryScan: () => invoke('battery:scan'),

  // Display
  displayScan: () => invoke('display:scan'),
  displayOpenSettings: () => invoke('display:open-settings'),

  // Scheduler
  schedulerGet: () => invoke('scheduler:get'),
  schedulerSave: (tasks) => invoke('scheduler:save', tasks),
  schedulerRunTask: (task) => invoke('scheduler:run-task', task),
  schedulerDelete: (taskName) => invoke('scheduler:delete', taskName),

  // Export
  exportPdf: () => invoke('export:pdf'),

  // Settings
  settingsGet: () => invoke('settings:get'),
  settingsSave: (data) => invoke('settings:save', data),

  // Utils
  confirm: (title, message) => invoke('dialog:confirm', { title, message }),
  scanAll: () => invoke('app:scan-all'),
})
