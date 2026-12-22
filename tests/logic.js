'use strict'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawn } = require('node:child_process')
const { check, summary, throws } = require('./check')
const { lastUses, rot13 } = require('../core/apps')
const duplicates = require('../core/duplicates')
const { runElevated } = require('../core/elevated')
const { clean, measure } = require('../core/files')
const { steamGames } = require('../core/games')
const { isUseless, lookup } = require('../core/knowledge')
const reportHtml = require('../core/report')
const { assess } = require('../core/score')
const state = require('../core/state')
const { taskXml } = require('../core/tasks')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cf-'))
const put = (name, content, ageHours = 48) => {
  const file = path.join(dir, name)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, content)
  const t = new Date(Date.now() - ageHours * 3_600_000)
  fs.utimesSync(file, t, t)
  return file
}
const ctx = { step() {} }

;(async () => {
  // Nettoyage : gain réel, fichiers récents gardés, liens non suivis, dossier protégé.
  put('dehors/precieux.txt', 'x'.repeat(5000))
  put('temp/vieux.log', 'x'.repeat(1000)); put('temp/a/b/vieux2.log', 'x'.repeat(500))
  const recent = put('temp/recent.log', 'x'.repeat(300), 1)
  const app = put('temp/portable/CleanForge.exe', 'x'.repeat(700))
  let links = true
  try { fs.symlinkSync(path.join(dir, 'dehors'), path.join(dir, 'temp', 'lien'), 'junction') } catch { links = false }
  const before = await measure(path.join(dir, 'temp'), { minAge: 24 * 3_600_000 })
  check('mesure', before.size === 2200 && before.count === 3, before)
  const r = await clean(path.join(dir, 'temp'), { minAge: 24 * 3_600_000, protect: [path.dirname(app)] })
  check('gain réel', r.freed === 1500 && r.removed === 2, r)
  check('fichiers récents et application gardés', fs.existsSync(recent) && fs.existsSync(app))
  check('lien non suivi', !links || fs.existsSync(path.join(dir, 'dehors', 'precieux.txt')))
  check('dossier inexistant', (await clean(path.join(dir, 'absent'))).freed === 0)

  // Doublons.
  const big = 'contenu '.repeat(20_000)
  const original = put('photos/vacances.jpg', big, 100)
  const copy = put('photos/vacances (1).jpg', big, 300)
  const third = put("photos/l'été & co/vacances - Copie.jpg", big, 10)
  put('photos/autre.jpg', 'different'.repeat(20_000).slice(0, big.length))
  const steps = []
  const found = await duplicates.scan({ root: path.join(dir, 'photos') }, { step: (p) => steps.push(p) })
  check('un groupe de trois', found.groups.length === 1 && found.groups[0].files.length === 3, found.groups)
  check('original reconnu', found.groups[0].files[0].path === original, found.groups[0].files[0])
  check('progression croissante jusqu’à 100', steps.at(-1) === 100 && steps.every((p, i) => !i || p >= steps[i - 1]) && steps.every((p) => p <= 100), steps)
  const trashed = []
  const trash = async (f) => { trashed.push(f); fs.unlinkSync(f) }
  await throws('jamais tous les exemplaires', () => duplicates.remove({ groups: [{ keep: original, remove: [original] }] }, { ...ctx, trash }), /gardé/)
  fs.appendFileSync(third, 'modifié')
  const removed = await duplicates.remove({ groups: [{ keep: original, remove: [copy, third] }] }, { ...ctx, trash })
  check('fichier modifié entre-temps épargné', removed.removed === 1 && removed.failed.length === 1 && trashed[0] === copy, removed)
  const ctrl = new AbortController(); ctrl.abort()
  await throws('annulation', () => duplicates.scan({ root: dir }, { ...ctx, signal: ctrl.signal }))

  // Dernière utilisation des applications.
  const apps = lastUses([
    { name: 'VLC media player', location: 'C:\\Program Files\\VideoLAN\\VLC', icon: '' }, { name: 'Outil (64-bit)', location: '', icon: '"C:\\Apps\\Outil\\outil.exe",0' },
    { name: 'Jamais', location: '', icon: '' }, { name: 'Racine', location: 'C:\\', icon: '' },
  ], [
    { name: rot13('{6D809377-6AF0-444B-8957-A3773F02200E}\\VideoLAN\\VLC\\vlc.exe'), at: '2026-01-05' }, { name: rot13('C:\\Apps\\Outil\\outil.exe'), at: '2025-03-01' },
    { name: rot13('C:\\Users\\x\\VLC media player.lnk'), at: '2026-02-01' },
  ])
  check('dernières ouvertures', apps[0].lastUsed === '2026-02-01' && apps[1].lastUsed === '2025-03-01' && apps[2].lastUsed === null && apps[3].lastUsed === null, apps)

  // Steam sur plusieurs disques.
  const lib2 = path.join(dir, 'disqueD')
  put('steam/steamapps/libraryfolders.vdf', `"libraryfolders"\n{ "0" { "path" "${path.join(dir, 'steam').replaceAll('\\', '\\\\')}" } "1" { "path" "${lib2.replaceAll('\\', '\\\\')}" } }`)
  put('steam/steamapps/appmanifest_1.acf', '"AppState" { "name" "Jeu Un" "installdir" "jeu1" "SizeOnDisk" "2000" "LastPlayed" "1700000000" }')
  put('disqueD/steamapps/appmanifest_2.acf', '"AppState" { "name" "Jeu Deux" "installdir" "jeu2" "SizeOnDisk" "9000" "LastPlayed" "0" }')
  put('steam/steamapps/appmanifest_3.acf', '"AppState" { "name" "Steamworks Common Redistributables" }')
  const games = await steamGames(path.join(dir, 'steam'))
  check('deux bibliothèques', games.length === 2 && games.find((g) => g.name === 'Jeu Un').lastPlayed === '2023-11-14' && games.find((g) => g.name === 'Jeu Deux').lastPlayed === null, games)

  // Base de connaissances.
  check('programme connu', lookup('Spotify')?.category === 'unnecessary' && isUseless({ label: 'Spotify', command: 'C:\\x\\Spotify.exe' }))
  check('pas de faux rapprochement', lookup('a') === null && lookup('Mon logiciel maison') === null && lookup('constructor') === null)

  // Tâches.
  const x = taskXml({ name: 'nettoyage', frequency: 'weekly', time: '09:30', day: 1 }, 'C:\\L\'outil & co\\Clean<Forge>.exe', '--tache=nettoyage')
  check('XML échappé', x.includes('&#39;outil &#38; co') && x.includes('<Monday />') && !x.includes('Clean<Forge>'))
  for (const bad of [{ name: 'x' }, { time: '25:00' }, { frequency: 'weekly', day: 9 }, { frequency: 'monthly', day: 31 }]) {
    await throws(`tâche refusée ${JSON.stringify(bad)}`, () => taskXml({ name: 'bilan', frequency: 'daily', time: '09:00', day: 1, ...bad }, 'a', 'b'))
  }

  // Note : chaque point perdu est expliqué.
  const clean100 = { storage: { volumes: [{ id: 'C:', size: 1000, free: 500 }], disks: [{ name: 'SSD', health: 0 }], items: [] }, startup: { items: [] }, drivers: { drivers: [] }, security: { antivirus: [{ name: 'Defender', active: true }], defender: { realtime: true, signatureAge: 0 }, firewall: [{ name: 'Public', on: true }], uac: true }, updates: { updates: [] }, system: {} }
  check('PC sain', assess(clean100).score === 100)
  check('autre antivirus accepté', assess({ ...clean100, security: { ...clean100.security, antivirus: [{ name: 'Avast', active: true }], defender: { realtime: false } } }).score === 100)
  const sick = assess({ ...clean100, storage: { ...clean100.storage, volumes: [{ id: 'C:', size: 1000, free: 20 }], disks: [{ name: 'HDD', health: 2 }] }, updates: { updates: [{ title: 'KB', critical: true }] } })
  check('constats classés', sick.score === 100 - sick.findings.reduce((n, f) => n + f.points, 0) && sick.findings[0].points === 30, sick)
  check('module manquant toléré', assess({}).score === 100)
  const html = reportHtml({ date: new Date().toISOString(), seconds: 3, analysed: 1200, volumes: [], errors: { updates: '<b>' }, ...sick, findings: [{ level: 'bad', title: '<script>', detail: '', points: 1 }] }, [])
  check('rapport échappé', !html.includes('<script>') && !html.includes(': <b>'))

  // État : écriture sûre, fichier abîmé mis de côté.
  const s = state.open(path.join(dir, 'etat'))
  const entry = s.journal.add({ label: 'Essai', undo: { action: 'x', params: {} } })
  s.journal.markUndone(entry.id)
  check('journal', !!state.open(path.join(dir, 'etat')).journal.get(entry.id).undoneAt)
  fs.writeFileSync(path.join(dir, 'etat', 'journal.json'), '{abîmé')
  check('fichier abîmé conservé', s.journal.list().length === 0 && fs.existsSync(path.join(dir, 'etat', 'journal.json.illisible')))

  // Droits administrateur.
  const launch = async (args) => { spawn(process.execPath, [path.join(__dirname, 'helper.js'), ...args], { stdio: 'inherit' }) }
  const seen = []
  const res = await runElevated('echo', { text: "l'été ; rm -rf" }, { step: (p, l) => seen.push(l) }, launch)
  check('aller-retour administrateur', res.recu === "l'été ; rm -rf" && seen.includes('moitié'), res)
  await throws('erreur transmise', () => runElevated('boum', {}, ctx, launch), /échec voulu/)
  await throws('action hors liste', () => runElevated('__proto__', {}, ctx, launch), /refusée/)
  await throws('refus de l’utilisateur', () => runElevated('echo', {}, ctx, async () => { throw new Error('REFUS') }), /rien n’a été modifié/)

  fs.rmSync(dir, { recursive: true, force: true })
  summary('Logique')
})()
