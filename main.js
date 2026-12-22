'use strict'
const { app, BrowserWindow, Notification, dialog, ipcMain, nativeTheme, screen, shell } = require('electron')
const path = require('node:path')

const { createEngine, adminActions } = require('./core/engine')
const { option, serveElevated } = require('./core/elevated')
const { runScript } = require('./core/powershell')
const reportHtml = require('./core/report')
const { TASKS } = require('./core/tasks')

const DEV_URL = !app.isPackaged && process.env.CLEANFORGE_DEV_URL
const ICON = path.join(__dirname, 'assets', 'icon.png')
app.setAppUserModelId('com.cleanforge.app')

// Une version portable se décompresse dans un dossier temporaire : c'est le
// fichier d'origine qu'il faut relancer plus tard.
const executable = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath
const prefix = app.isPackaged ? [] : [`"${app.getAppPath()}"`]

function makeEngine() {
  return createEngine({
    dir: app.getPath('userData'),
    launchElevated: (args) => runScript('run-as-admin', { file: process.execPath, arguments: [...prefix, ...args].join(' ') }, { timeout: 180_000 }),
    trash: (file) => shell.trashItem(file),
    protect: [app.getAppPath(), path.dirname(process.execPath)],
    openExternal: (url) => shell.openExternal(url),
    openPath: (file) => shell.openPath(file),
    showItem: (file) => shell.showItemInFolder(path.resolve(file)),
    taskCommand: (name) => ({ command: executable, args: [...prefix, `--tache=${name}`].join(' ') }),
  })
}

if (option(process.argv, 'eleve')) {
  app.whenReady().then(() => serveElevated(process.argv, adminActions)).catch(() => {}).finally(() => app.exit())
} else if (option(process.argv, 'tache')) {
  app.whenReady().then(() => runTask(option(process.argv, 'tache'))).catch(() => {}).finally(() => app.exit())
} else if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  let win = null
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus() } })
  app.on('window-all-closed', () => app.quit())
  app.whenReady().then(() => {
    const engine = makeEngine()
    nativeTheme.themeSource = engine.state.settings.get().theme || 'system'
    win = createWindow()
    wire(engine, () => win)
  })
}

/** Tâche programmée : aucune fenêtre, un résultat dans le journal et une notification. */
async function runTask(name) {
  const engine = makeEngine()
  const ctx = { step() {} }
  let body
  try {
    if (name === 'nettoyage') {
      const { freed } = await engine.act('storage.clean', { ids: ['temp', 'inet', 'dumps'] }, ctx)
      body = `${Math.round(freed / 1e6).toLocaleString('fr-FR')} Mo libérés.`
    } else if (name === 'bilan') {
      const { report } = await engine.overview(ctx)
      body = report.findings.length ? `Note : ${report.score} sur 100. ${report.findings[0].title}.` : 'Aucun problème trouvé.'
    } else return
  } catch (err) {
    body = `La tâche a échoué : ${err.message}`
    engine.state.journal.add({ kind: 'system', label: `${TASKS[name]} : échec`, detail: err.message })
  }
  if (!Notification.isSupported()) return
  await new Promise((resolve) => {
    const notice = new Notification({ title: TASKS[name], body, icon: ICON })
    notice.on('show', () => setTimeout(resolve, 1500))
    notice.on('failed', resolve)
    setTimeout(resolve, 5000)
    notice.show()
  })
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1180, height: 800, minWidth: 880, minHeight: 600, show: false,
    title: 'CleanForge', icon: ICON, autoHideMenuBar: true,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0f1720' : '#f4f6f8',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  })
  if (app.isPackaged) win.removeMenu()
  win.once('ready-to-show', () => win.show())
  // L'interface n'ouvre ni page web ni nouvelle fenêtre.
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (e) => { if (!DEV_URL || !e.url.startsWith(DEV_URL)) e.preventDefault() })
  if (DEV_URL) win.loadURL(DEV_URL)
  else win.loadFile(path.join(__dirname, 'dist', 'index.html'))
  return win
}

function wire(engine, getWindow) {
  const jobs = new Map()
  const handle = (channel, work) => ipcMain.handle(channel, async (event, payload = {}) => {
    if (event.senderFrame !== getWindow()?.webContents.mainFrame) return { error: 'Appel refusé.' }
    try { return { data: await work(payload) } } catch (err) { return { error: err.name === 'AbortError' ? 'Annulé.' : err.message } }
  })
  const withJob = (work) => async ({ job, ...payload }) => {
    const controller = new AbortController()
    jobs.set(job, controller)
    const send = (data) => { const w = getWindow(); if (w && !w.isDestroyed()) w.webContents.send('progress', { job, ...data }) }
    let last = ''
    const ctx = {
      signal: controller.signal,
      step: (pct, label) => { const key = `${pct}|${label}`; if (key !== last) { last = key; send({ pct, label }) } },
      module: (module) => send({ module }),
    }
    try { return await work(payload, ctx) } finally { jobs.delete(job) }
  }

  handle('scan', withJob(async ({ name, params }, ctx) => {
    const data = await engine.scan(name, params, ctx)
    if (name === 'hardware') {
      data.screens = screen.getAllDisplays().map((d) => ({ label: d.label, width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor), refresh: Math.round(d.displayFrequency), scale: d.scaleFactor }))
    }
    return data
  }))
  handle('overview', withJob((_p, ctx) => engine.overview(ctx)))
  handle('act', withJob(async ({ name, params }, ctx) => {
    const result = await engine.act(name, params, ctx)
    if (name === 'settings.set') nativeTheme.themeSource = result.theme || 'system'
    return result
  }))
  handle('cancel', ({ job }) => { jobs.get(job)?.abort(); return true })
  handle('state', () => ({ settings: engine.state.settings.get(), journal: engine.state.journal.list(), reports: engine.state.reports.list(), game: engine.state.game.get(), version: app.getVersion() }))
  handle('pick-folder', async () => {
    const r = await dialog.showOpenDialog(getWindow(), { properties: ['openDirectory'], title: 'Choisir un dossier' })
    return r.canceled ? null : r.filePaths[0]
  })
  handle('pdf', async () => {
    const report = engine.state.reports.list()[0]
    if (!report) throw new Error('Faites d’abord un bilan.')
    const { canceled, filePath } = await dialog.showSaveDialog(getWindow(), {
      title: 'Enregistrer le bilan', defaultPath: path.join(app.getPath('documents'), `Bilan CleanForge ${report.date.slice(0, 10)}.pdf`), filters: [{ name: 'PDF', extensions: ['pdf'] }],
    })
    if (canceled) return null
    const paper = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } })
    try {
      await paper.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(reportHtml(report, engine.state.journal.list()))}`)
      await require('node:fs/promises').writeFile(filePath, await paper.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { top: 0.6, bottom: 0.6, left: 0.6, right: 0.6 } }))
    } finally { paper.destroy() }
    return filePath
  })
}
