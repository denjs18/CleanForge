'use strict'
// Sur un vrai Windows seulement : chaque analyse, puis des actions réversibles
// sur des éléments créés pour l'occasion.
if (process.platform !== 'win32') { console.log('Tests Windows ignorés sur ce système.'); process.exit() }
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { check, summary, throws } = require('./check')
const { createEngine } = require('../core/engine')
const { runScript } = require('../core/powershell')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cf l'été "))
const helper = path.join(__dirname, 'helper.js')
const opened = []
const engine = createEngine({
  dir: path.join(dir, 'etat'),
  launchElevated: (args) => runScript('run-as-admin', { file: process.execPath, arguments: [`"${helper}"`, '--reel', ...args].join(' ') }),
  trash: async (f) => fs.unlinkSync(f), openExternal: (u) => opened.push(u), openPath: (p) => opened.push(p), showItem: (p) => opened.push(p),
  taskCommand: (name) => ({ command: process.execPath, args: `--tache=${name}` }),
})
const reg = (...args) => execFileSync('reg.exe', args, { encoding: 'latin1' })
const RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
const timed = async (name, work) => { const t = Date.now(); const r = await work(); console.log(`  ${name} : ${((Date.now() - t) / 1000).toFixed(1)} s`); return r }

;(async () => {
  const echo = await runScript('self-test', { text: "l'été ; Get-Date \" $x 日本" })
  check('accents et caractères spéciaux', echo.echo === "l'été ; Get-Date \" $x 日本" && Array.isArray(echo.list) && echo.empty.length === 0, echo)

  const shapes = {
    startup: (d) => Array.isArray(d.items), apps: (d) => d.apps.length > 3 && d.apps.every((a) => a.id && a.name),
    processes: (d) => d.processes.length > 10 && d.cpu >= 0 && d.cpu <= 100, services: (d) => Array.isArray(d.services) && d.services.every((s) => !/^"?c:\\windows\\/i.test(s.path)),
    power: (d) => d.plans.length > 0 && /^[0-9a-f-]{36}$/.test(d.active), games: (d) => Array.isArray(d.games), hardware: (d) => Array.isArray(d.zones) && Array.isArray(d.cards),
    drivers: (d) => d.drivers.length > 5 && d.drivers.every((x) => x.name), network: (d) => d.adapters.length > 0 && Array.isArray(d.connections),
    security: (d) => d.firewall.length === 3, system: (d) => /Windows/.test(d.os) && d.ram > 1e9 && Array.isArray(d.errors),
    storage: (d) => d.volumes.length > 0 && d.volumes[0].size > 1e9 && d.items.some((i) => i.id === 'windows-temp' || i.id === 'temp'),
  }
  await Promise.all(Object.entries(shapes).map(async ([name, ok]) => {
    const steps = []
    try {
      const d = await timed(name, () => engine.scan(name, {}, { step: (p) => steps.push(p) }))
      check(`analyse ${name}`, ok(d), JSON.stringify(d).slice(0, 600))
      check(`progression ${name}`, steps.length > 0 && steps.every((p, i) => !i || p >= steps[i - 1]), steps)
    } catch (e) { check(`analyse ${name}`, false, e.message) }
  }))
  const ctx = { step() {} }

  // Démarrage : désactiver garde la commande, annuler rétablit.
  const name = "CleanForge l'essai [1]"
  reg('add', RUN, '/v', name, '/t', 'REG_SZ', '/d', 'C:\\essai\\essai.exe /x', '/f')
  const find = async () => (await engine.scan('startup', {}, ctx)).items.find((i) => i.name === name)
  check('entrée visible', (await find())?.enabled === true)
  await engine.act('startup.set', { source: 'user', name, enabled: false }, ctx)
  const off = await find()
  check('désactivée sans perte', off?.enabled === false && off.command === 'C:\\essai\\essai.exe /x', off)
  await engine.act('journal.undo', { id: engine.state.journal.list()[0].id }, ctx)
  check('annulée', (await find())?.enabled === true)
  reg('delete', RUN, '/v', name, '/f')
  await throws('emplacement inconnu', () => engine.act('startup.set', { source: 'x', name: 'y', enabled: false }, ctx))

  // Droits administrateur, sur un service créé pour le test.
  const service = 'CleanForgeEssai'
  execFileSync('sc.exe', ['create', service, 'binPath=', 'C:\\essai\\service.exe', 'start=', 'auto'])
  try {
    const mode = async () => (await engine.scan('services', {}, ctx)).services.find((s) => s.name === service)?.mode
    check('service visible', (await mode()) === 'Auto')
    await engine.act('service.set', { name: service, label: 'Essai', mode: 'manual', previous: 'auto' }, ctx)
    check('service à la demande', (await mode()) === 'Manual', await mode())
    await engine.act('journal.undo', { id: engine.state.journal.list()[0].id }, ctx)
    check('service rétabli', (await mode()) === 'Auto')
  } catch (e) { check('service', false, e.message) } finally { execFileSync('sc.exe', ['delete', service]) }

  // Tâches programmées.
  for (const plan of [{ name: 'bilan', frequency: 'monthly', time: '09:30', day: 3 }, { name: 'nettoyage', frequency: 'weekly', time: '12:00', day: 5 }]) {
    try {
      await engine.act('tasks.set', plan, ctx)
      const t = (await engine.scan('tasks', {}, ctx)).tasks.find((x) => x.name === plan.name)
      check(`tâche ${plan.name}`, t.registered && new Date(t.next).getDate() === (plan.name === 'bilan' ? 3 : new Date(t.next).getDate()) && t.next.includes(plan.time) && t.plan.day === plan.day, t)
      await engine.act('tasks.remove', { name: plan.name }, ctx)
      check(`tâche ${plan.name} retirée`, !(await engine.scan('tasks', {}, ctx)).tasks.find((x) => x.name === plan.name).registered)
    } catch (e) { check(`tâche ${plan.name}`, false, e.message) }
  }

  // Alimentation et mode jeu : l'état d'origine revient exactement.
  try {
    const before = await engine.scan('power', {}, ctx)
    await engine.act('power.delay', { setting: 'screenAc', minutes: 17, previous: before.screenAc }, ctx)
    check('délai appliqué', (await engine.scan('power', {}, ctx)).screenAc === 17)
    await engine.act('journal.undo', { id: engine.state.journal.list()[0].id }, ctx)
    check('délai rétabli', (await engine.scan('power', {}, ctx)).screenAc === before.screenAc)
    await engine.act('game.on', {}, ctx)
    const during = await engine.scan('power', {}, ctx)
    check('mode jeu', during.gameDvr === 0 && during.appCapture === 0)
    await engine.act('game.off', {}, ctx)
    const after = await engine.scan('power', {}, ctx)
    check('mode jeu annulé', after.active === before.active && (after.gameDvr ?? null) === (before.gameDvr ?? null) && (after.appCapture ?? null) === (before.appCapture ?? null), [before, after])
  } catch (e) { check('alimentation', false, e.message) }

  // Désinstallation factice : la commande vient du registre.
  const UN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\CleanForgeEssai'
  reg('add', UN, '/v', 'DisplayName', '/d', 'Essai CleanForge', '/f')
  reg('add', UN, '/v', 'UninstallString', '/d', `"C:\\Windows\\System32\\reg.exe" delete "${UN}" /f`, '/f')
  const app = (await engine.scan('apps', {}, ctx)).apps.find((a) => a.name === 'Essai CleanForge')
  check('désinstallation vérifiée', !!app && (await engine.act('apps.uninstall', { id: app.id, name: app.name }, ctx)).removed === true, app)

  // Programme ouvert puis fermé, corbeille, nettoyage de Windows avec droits administrateur.
  await throws('programme de Windows protégé', () => engine.act('process.close', { name: 'csrss' }, ctx), /Windows/)
  const victim = path.join(dir, 'cfvictime.exe')
  fs.copyFileSync('C:\\Windows\\System32\\ping.exe', victim)
  require('node:child_process').spawn(victim, ['-t', '127.0.0.1'], { stdio: 'ignore' })
  await new Promise((r) => setTimeout(r, 1000))
  const closed = await engine.act('process.close', { name: 'cfvictime', force: true }, ctx)
  check('programme fermé', closed.closed === 1 && closed.left === 0, closed)
  const junk = 'C:\\Windows\\Temp\\cleanforge-essai.tmp'
  fs.writeFileSync(junk, 'x'.repeat(100_000))
  const old = new Date(Date.now() - 3 * 86_400_000)
  fs.utimesSync(junk, old, old)
  const freed = await timed('nettoyage administrateur', () => engine.act('storage.clean', { ids: ['windows-temp'] }, ctx))
  check('nettoyage administrateur', !fs.existsSync(junk) && freed.freed >= 100_000, freed)
  check('corbeille', (await engine.act('storage.empty-bin', {}, ctx)).freed >= 0)

  const modules = []
  const { report } = await timed('bilan', () => engine.overview({ ...ctx, module: (m) => modules.push(m) }))
  check('bilan', report.score >= 0 && report.score <= 100 && modules.filter((m) => ['done', 'error'].includes(m.status)).length === 6, report)
  console.log('  constats :', report.findings.map((f) => f.title).join(' | '), report.errors)

  fs.rmSync(dir, { recursive: true, force: true })
  summary('Windows')
  process.exit()
})().catch((e) => { console.error(e); process.exit(1) })
