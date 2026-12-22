'use strict'
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')

const { HOUR, clean, measure, walk } = require('./files')
const { asArray, runProgram, runScript } = require('./powershell')

const BROWSERS = [
  ['chrome', 'Google Chrome', 'chrome.exe', ['Google', 'Chrome', 'User Data']],
  ['edge', 'Microsoft Edge', 'msedge.exe', ['Microsoft', 'Edge', 'User Data']],
  ['brave', 'Brave', 'brave.exe', ['BraveSoftware', 'Brave-Browser', 'User Data']],
  ['opera', 'Opera', 'opera.exe', ['Opera Software', 'Opera Stable']],
  ['firefox', 'Mozilla Firefox', 'firefox.exe', ['Mozilla', 'Firefox', 'Profiles']],
]
const CACHES = ['Cache', 'Code Cache', 'GPUCache', 'cache2']

async function browserCaches(root) {
  const found = []
  const profiles = [root, ...(await fs.readdir(root, { withFileTypes: true }).catch(() => [])).filter((e) => e.isDirectory()).map((e) => path.join(root, e.name))]
  for (const profile of profiles) {
    for (const name of CACHES) {
      const dir = path.join(profile, name)
      if (await fs.lstat(dir).then((s) => s.isDirectory()).catch(() => false)) found.push(dir)
    }
  }
  // Un profil nommé « Cache » serait déjà compté avec son parent.
  return found.filter((d) => !found.some((o) => o !== d && d.startsWith(o + path.sep)))
}

/** Ce que CleanForge sait nettoyer sans risque : que des fichiers recréés au besoin. */
async function targets(env = process.env) {
  const local = env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
  const windows = env.SystemRoot || 'C:\\Windows'
  const list = [
    { id: 'temp', label: 'Fichiers temporaires', hint: 'Laissés par vos programmes. Ceux de moins de 24 heures sont gardés.', dirs: [env.TEMP || os.tmpdir()], minAge: 24 * HOUR },
    { id: 'inet', label: 'Cache Internet de Windows', hint: 'Images et pages gardées par d’anciens programmes.', dirs: [path.join(local, 'Microsoft', 'Windows', 'INetCache')] },
    { id: 'dumps', label: 'Rapports de plantage', hint: 'Utiles seulement pour un dépannage en cours.', dirs: [path.join(local, 'CrashDumps')] },
  ]
  for (const [id, label, exe, parts] of BROWSERS) {
    const dirs = await browserCaches(path.join(local, ...parts))
    if (dirs.length) list.push({ id, label: `Cache de ${label}`, hint: 'Vos mots de passe, favoris et onglets ne sont pas touchés.', dirs, exe, app: label })
  }
  list.push(
    { id: 'windows-temp', label: 'Fichiers temporaires de Windows', hint: 'Partagés par tous les comptes du PC.', dirs: [path.join(windows, 'Temp')], minAge: 24 * HOUR, admin: true },
    { id: 'windows-update', label: 'Mises à jour déjà téléchargées', hint: 'Windows retéléchargera ce dont il a besoin.', dirs: [path.join(windows, 'SoftwareDistribution', 'Download')], admin: true, service: 'wuauserv' },
    { id: 'minidump', label: 'Rapports d’écran bleu', hint: 'Gardez-les si vous cherchez la cause d’un plantage.', dirs: [path.join(windows, 'Minidump')], admin: true, optional: true },
  )
  return list
}

async function recycleBinSize(drives) {
  let size = 0
  let count = 0
  for (const drive of drives) {
    for await (const { path: file, stat } of walk(path.join(`${drive}\\`, '$Recycle.Bin'))) {
      if (path.basename(file).startsWith('$I') || path.basename(file) === 'desktop.ini') continue
      size += stat.size
      count += 1
    }
  }
  return { size, count }
}

async function scan(_params, ctx) {
  ctx.step(2, 'Lecture des partitions')
  const { volumes, disks } = await runScript('volumes', {}, { signal: ctx.signal })
  const list = await targets()
  const items = []
  for (const [i, t] of list.entries()) {
    ctx.step(20 + Math.round((65 * i) / list.length), t.label)
    let total = { size: 0, count: 0, denied: false }
    for (const dir of t.dirs) {
      const m = await measure(dir, { minAge: t.minAge, signal: ctx.signal })
      total = { size: total.size + m.size, count: total.count + m.count, denied: total.denied || m.denied }
    }
    const { id, label, hint, admin = false, optional = false, app } = t
    if (total.count || total.denied) items.push({ id, label, hint, admin, optional, app, size: total.denied && !total.size ? null : total.size, count: total.count })
  }
  ctx.step(88, 'Corbeille')
  const bin = await recycleBinSize(asArray(volumes).map((v) => v.id))
  ctx.step(100, 'Terminé')
  return { volumes: asArray(volumes), disks: asArray(disks), items, bin, analysed: items.reduce((n, i) => n + i.count, bin.count) }
}

async function isRunning(exe) {
  const { output } = await runProgram('tasklist.exe', ['/fo', 'csv', '/nh', '/fi', `IMAGENAME eq ${exe}`])
  return output.toString('latin1').toLowerCase().includes(`"${exe}"`)
}

async function cleanTargets(ids, ctx, { admin }) {
  const list = (await targets()).filter((t) => ids.includes(t.id) && !!t.admin === admin)
  const results = []
  for (const [i, t] of list.entries()) {
    const label = `Nettoyage : ${t.label.toLowerCase()}`
    ctx.step(Math.round((100 * i) / list.length), label)
    if (t.exe && await isRunning(t.exe).catch(() => false)) {
      results.push({ id: t.id, label: t.label, freed: 0, removed: 0, kept: 0, skipped: `Fermez ${t.app}, puis recommencez.` })
      continue
    }
    const wasRunning = t.service ? /RUNNING/.test((await runProgram('sc.exe', ['query', t.service])).output.toString('latin1')) : false
    if (wasRunning) await runProgram('net.exe', ['stop', t.service, '/y'])
    const sum = { freed: 0, removed: 0, kept: 0 }
    try {
      for (const dir of t.dirs) {
        const r = await clean(dir, { minAge: t.minAge, signal: ctx.signal, protect: ctx.protect, onProgress: () => ctx.step(Math.round((100 * (i + 0.5)) / list.length), label) })
        for (const k of Object.keys(sum)) sum[k] += r[k]
      }
    } finally {
      if (wasRunning) await runProgram('net.exe', ['start', t.service])
    }
    results.push({ id: t.id, label: t.label, ...sum })
  }
  ctx.step(100, 'Terminé')
  return { results, freed: results.reduce((n, r) => n + r.freed, 0) }
}

async function emptyBin(_params, ctx) {
  const { volumes } = await runScript('volumes')
  const drives = asArray(volumes).map((v) => v.id)
  const before = await recycleBinSize(drives)
  ctx.step(30, 'Vidage de la corbeille')
  await runScript('bin-empty')
  const after = await recycleBinSize(drives)
  return { freed: Math.max(0, before.size - after.size) }
}

/** Taille de chaque sous-dossier, pour trouver ce qui prend de la place. */
async function folders({ root } = {}, ctx) {
  const top = path.resolve(root || os.homedir())
  const entries = await fs.readdir(top, { withFileTypes: true })
  const dirs = entries.filter((e) => e.isDirectory() && !e.isSymbolicLink())
  const rows = []
  let own = 0
  for (const e of entries.filter((x) => x.isFile())) own += (await fs.lstat(path.join(top, e.name)).catch(() => ({ size: 0 }))).size
  for (const [i, e] of dirs.entries()) {
    ctx.step(Math.round((100 * i) / dirs.length), e.name)
    const m = await measure(path.join(top, e.name), { signal: ctx.signal })
    if (m.size) rows.push({ name: e.name, path: path.join(top, e.name), size: m.size, count: m.count })
  }
  ctx.step(100, 'Terminé')
  const parent = path.dirname(top)
  return { root: top, parent: parent === top ? null : parent, own, rows: rows.sort((a, b) => b.size - a.size), analysed: rows.reduce((n, r) => n + r.count, 0) }
}

module.exports = { targets, scan, cleanTargets, emptyBin, folders, isRunning }
