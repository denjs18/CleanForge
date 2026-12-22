'use strict'
// Analyses et actions, sans dépendance à Electron : testable seul.
const os = require('node:os')
const path = require('node:path')

const adminActions = require('./admin-actions')
const apps = require('./apps')
const duplicates = require('./duplicates')
const { runElevated } = require('./elevated')
const games = require('./games')
const { isUseless, lookup } = require('./knowledge')
const { asArray, runProgram, runScript } = require('./powershell')
const { assess } = require('./score')
const stateStore = require('./state')
const storage = require('./storage')
const tasks = require('./tasks')

const HIGH = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c'
const GUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const DELAYS = { screenAc: 'monitor-timeout-ac', screenDc: 'monitor-timeout-dc', sleepAc: 'standby-timeout-ac', sleepDc: 'standby-timeout-dc' }

const PAGES = {
  updates: 'ms-settings:windowsupdate', apps: 'ms-settings:appsfeatures', network: 'ms-settings:network', display: 'ms-settings:display',
  power: 'ms-settings:powersleep', security: 'windowsdefender:', focus: 'ms-settings:quiethours', store: 'ms-settings:startupapps',
}

function createEngine({ dir, launchElevated, trash, protect = [], openExternal, openPath, showItem, taskCommand }) {
  const state = stateStore.open(dir)
  const elevated = (action, params, ctx) => runElevated(action, params, ctx, launchElevated)
  const ps = (name, params, ctx) => runScript(name, params, { onStep: ctx.step, signal: ctx.signal })

  const scans = {
    storage: storage.scan,
    folders: storage.folders,
    duplicates: duplicates.scan,
    apps: apps.scan,
    games: async (p, ctx) => ({ ...(await games.scan(p, ctx)), mode: state.game.get() }),
    network: async (_p, ctx) => {
      const d = await ps('network', {}, ctx)
      return { ...d, adapters: asArray(d.adapters), connections: asArray(d.connections).sort((a, b) => b.count - a.count), analysed: asArray(d.connections).length }
    },
    startup: async (_p, ctx) => {
      const items = asArray((await ps('startup', {}, ctx)).items).map((i) => {
        const known = lookup(i.label, i.command)
        return { ...i, known: known && { name: known.name, description: known.descriptionFR, category: known.category }, useless: isUseless(i) }
      })
      return { items, analysed: items.length }
    },
    processes: async (_p, ctx) => {
      const idle = () => os.cpus().reduce((n, c) => ({ idle: n.idle + c.times.idle, all: n.all + Object.values(c.times).reduce((x, y) => x + y) }), { idle: 0, all: 0 })
      const a = idle()
      const { processes } = await ps('processes', {}, ctx)
      const b = idle()
      const groups = new Map()
      for (const p of asArray(processes)) {
        const g = groups.get(p.name) || { name: p.name, label: '', cpu: 0, ram: 0, count: 0, mine: false }
        Object.assign(g, { cpu: g.cpu + p.cpu, ram: g.ram + p.ram, count: g.count + 1, label: g.label || p.label, mine: g.mine || p.mine })
        groups.set(p.name, g)
      }
      const list = [...groups.values()].map((g) => {
        const known = lookup(g.name)
        return { ...g, cpu: Math.round(g.cpu * 10) / 10, known: known && { name: known.name, description: known.descriptionFR }, system: !g.mine || known?.category === 'system' }
      }).sort((x, y) => y.ram - x.ram)
      return { cpu: Math.round(100 - (100 * (b.idle - a.idle)) / Math.max(1, b.all - a.all)), ramTotal: os.totalmem(), ramFree: os.freemem(), processes: list, analysed: asArray(processes).length }
    },
    services: async (_p, ctx) => {
      const changed = state.journal.list().filter((e) => e.kind === 'service' && !e.undoneAt).map((e) => e.undo.params.name)
      const { services } = await ps('services', { keep: changed }, ctx)
      // Les services de Windows ne sont pas proposés : les changer casse plus qu'il ne répare.
      const list = asArray(services).filter((s) => s.path && !/^"?(\\\?\?\\)?([a-z]:\\windows\\|%systemroot%|system32)/i.test(s.path))
      return { services: list.sort((a, b) => a.label.localeCompare(b.label, 'fr')), analysed: asArray(services).length }
    },
    power: async (_p, ctx) => { const d = await ps('power', {}, ctx); return { ...d, plans: asArray(d.plans), analysed: asArray(d.plans).length } },
    drivers: async (_p, ctx) => {
      const list = asArray((await ps('drivers', {}, ctx)).drivers)
      const limit = new Date(Date.now() - 5 * 365 * 86_400_000).toISOString().slice(0, 10)
      // Microsoft date volontairement ses pilotes génériques de 2006 : ils ne sont pas anciens.
      const rows = list.map((d) => ({ ...d, old: !!d.date && d.date < limit && !/microsoft/i.test(d.vendor) }))
      return { drivers: rows.sort((a, b) => a.signed - b.signed || b.old - a.old || a.name.localeCompare(b.name, 'fr')), analysed: rows.length }
    },
    hardware: async (_p, ctx) => {
      const d = await ps('hardware', {}, ctx)
      for (const k of ['zones', 'cards', 'modes', 'native']) d[k] = asArray(d[k])
      return { ...d, analysed: d.zones.length + d.cards.length + (d.battery ? 1 : 0) }
    },
    security: async (_p, ctx) => { const d = await ps('security', {}, ctx); return { ...d, antivirus: asArray(d.antivirus), firewall: asArray(d.firewall), analysed: 4 } },
    updates: async (_p, ctx) => { const updates = asArray((await runScript('updates', {}, { onStep: ctx.step, signal: ctx.signal, timeout: 180_000 })).updates); return { updates, analysed: updates.length } },
    system: async (_p, ctx) => { const d = await ps('system', {}, ctx); return { ...d, errors: d.errors && asArray(d.errors), analysed: 1 } },
    tasks: async () => ({ tasks: await tasks.list(state.settings.get().tasks) }),
  }

  const startupEntry = ({ source, name, label, enabled, admin }) => state.journal.add({
    kind: 'startup', label: `${label || name} ${enabled ? 'réactivé' : 'désactivé'} au démarrage`,
    undo: { action: 'startup.set', params: { source, name, label, enabled: !enabled, admin } },
  })

  const actions = {
    'storage.clean': async ({ ids }, ctx) => {
      const user = await storage.cleanTargets(ids, ctx, { admin: false })
      const adminIds = (await storage.targets()).filter((t) => t.admin && ids.includes(t.id)).map((t) => t.id)
      let results = user.results
      if (adminIds.length) {
        try { results = results.concat((await elevated('storage.clean', { ids: adminIds }, ctx)).results) } catch (err) {
          // Un refus n'efface pas ce qui a déjà été nettoyé.
          results = results.concat(adminIds.map((id) => ({ id, label: 'Dossiers de Windows', freed: 0, removed: 0, kept: 0, skipped: err.message })))
        }
      }
      const freed = results.reduce((n, r) => n + r.freed, 0)
      if (results.some((r) => r.removed)) state.journal.add({ kind: 'clean', label: 'Nettoyage', detail: results.filter((r) => r.removed).map((r) => r.label).join(', '), freed })
      return { results, freed }
    },
    'storage.empty-bin': async (p, ctx) => {
      const r = await storage.emptyBin(p, ctx)
      state.journal.add({ kind: 'clean', label: 'Corbeille vidée', freed: r.freed })
      return r
    },
    'duplicates.remove': async (p, ctx) => {
      const r = await duplicates.remove(p, { ...ctx, trash })
      if (r.removed) state.journal.add({ kind: 'duplicates', label: `${r.removed} ${r.removed > 1 ? 'doublons mis' : 'doublon mis'} à la corbeille`, detail: 'Ils y restent récupérables tant que vous ne la videz pas.' })
      return r
    },
    'startup.set': async ({ source, name, label, enabled, admin }, ctx) => {
      if (admin) await elevated('startup.set', { items: [{ source, name, enabled }] }, ctx)
      else await runScript('startup-set', { source, name, enabled })
      return { undo: startupEntry({ source, name, label, enabled, admin }).id }
    },
    // Plusieurs programmes d'un coup : une seule demande d'autorisation.
    'startup.disable': async ({ items }, ctx) => {
      const own = items.filter((i) => !i.admin)
      const machine = items.filter((i) => i.admin)
      let done = 0
      for (const i of own) { await runScript('startup-set', { source: i.source, name: i.name, enabled: false }); startupEntry({ ...i, enabled: false }); done += 1 }
      if (machine.length) {
        await elevated('startup.set', { items: machine.map((i) => ({ source: i.source, name: i.name, enabled: false })) }, ctx)
        for (const i of machine) { startupEntry({ ...i, enabled: false }); done += 1 }
      }
      return { done }
    },
    'apps.uninstall': async ({ id, name }) => {
      const r = await runScript('app-uninstall', { id }, { timeout: 1_800_000 })
      if (r.removed) state.journal.add({ kind: 'app', label: `${name} désinstallé` })
      return r
    },
    'process.close': async ({ name, force }) => {
      if (lookup(name)?.category === 'system') throw new Error('Ce programme fait partie de Windows.')
      return runScript('process-close', { name, force: !!force })
    },
    'service.set': async ({ name, label, mode, previous }, ctx) => {
      await elevated('service.set', { name, mode }, ctx)
      const entry = state.journal.add({ kind: 'service', label: `Service ${label} : ${mode === 'manual' ? 'démarrage à la demande' : 'démarrage automatique'}`, undo: { action: 'service.set', params: { name, label, mode: previous, previous: mode } } })
      return { undo: entry.undo ? entry.id : null }
    },
    'power.plan': async ({ id, name, previous }) => {
      if (!GUID.test(id)) throw new Error('Mode inconnu.')
      const { code } = await runProgram('powercfg.exe', ['/setactive', id])
      if (code !== 0) throw new Error('Windows a refusé ce mode d’alimentation.')
      const entry = state.journal.add({ kind: 'power', label: `Mode d’alimentation : ${name}`, ...(previous && { undo: { action: 'power.plan', params: { id: previous.id, name: previous.name, previous: { id, name } } } }) })
      return { undo: entry.undo ? entry.id : null }
    },
    'power.delay': async ({ setting, minutes, previous }) => {
      const value = Number(minutes)
      if (!Object.hasOwn(DELAYS, setting) || !Number.isInteger(value) || value < 0 || value > 600) throw new Error('Délai invalide.')
      const { code } = await runProgram('powercfg.exe', ['/change', DELAYS[setting], String(value)])
      if (code !== 0) throw new Error('Windows a refusé ce réglage.')
      const entry = previous == null ? null : state.journal.add({ kind: 'power', label: `Délai de ${setting.startsWith('screen') ? 'l’écran' : 'veille'} : ${value ? `${value} min` : 'jamais'}`, undo: { action: 'power.delay', params: { setting, minutes: previous, previous: value } } })
      return { undo: entry?.id ?? null }
    },
    'game.on': async (_p, ctx) => {
      if (state.game.get()) return state.game.get()
      const before = await ps('power', {}, ctx)
      const saved = { since: new Date().toISOString(), plan: before.active, gameDvr: before.gameDvr ?? null, appCapture: before.appCapture ?? null, changes: [] }
      state.game.set(saved) // enregistré avant de modifier : une panne ne perd pas l'état d'origine
      if (asArray(before.plans).some((p) => p.id === HIGH) && before.active !== HIGH && (await runProgram('powercfg.exe', ['/setactive', HIGH])).code === 0) saved.changes.push('Mode d’alimentation « Performances élevées »')
      if (before.gameDvr !== 0 || before.appCapture !== 0) {
        await runScript('gamedvr-set', { gameDvr: 0, appCapture: 0 })
        saved.changes.push('Enregistrement en arrière-plan des parties coupé')
      }
      return state.game.set(saved)
    },
    'game.off': async () => {
      const saved = state.game.get()
      if (!saved) return { ok: true }
      if (saved.plan && GUID.test(saved.plan)) await runProgram('powercfg.exe', ['/setactive', saved.plan])
      await runScript('gamedvr-set', { gameDvr: saved.gameDvr, appCapture: saved.appCapture })
      state.game.set(null)
      return { ok: true }
    },
    'system.repair': async (p, ctx) => {
      const r = await elevated('system.repair', p, ctx)
      state.journal.add({ kind: 'system', label: 'Fichiers de Windows contrôlés', detail: r.message })
      return r
    },
    'hardware.temperatures': (p, ctx) => elevated('temperatures', p, ctx),
    'tasks.set': async (plan) => {
      const { command, args } = taskCommand(plan.name)
      await tasks.set(plan, command, args)
      state.settings.set({ tasks: { ...state.settings.get().tasks, [plan.name]: { frequency: plan.frequency, time: plan.time, day: plan.day } } })
      return { ok: true }
    },
    'tasks.remove': async ({ name }) => {
      await tasks.remove(name)
      const { [name]: _gone, ...rest } = state.settings.get().tasks || {}
      state.settings.set({ tasks: rest })
      return { ok: true }
    },
    'journal.undo': async ({ id }, ctx) => {
      const entry = state.journal.get(id)
      if (!entry?.undo || entry.undoneAt) throw new Error('Cette action ne peut pas être annulée.')
      const r = await actions[entry.undo.action](entry.undo.params, ctx)
      state.journal.markUndone(id)
      return r
    },
    open: async ({ page, path: target }) => {
      if (page === 'devices') await openPath(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'devmgmt.msc'))
      else if (Object.hasOwn(PAGES, page)) await openExternal(PAGES[page])
      else if (target) showItem(target)
      return { ok: true }
    },
    'settings.set': async (patch) => state.settings.set(Object.fromEntries(Object.entries(patch).filter(([k]) => ['theme'].includes(k)))),
  }

  const OVERVIEW = ['storage', 'startup', 'drivers', 'security', 'updates', 'system']

  /** Bilan : les modules avancent en parallèle ; l'échec de l'un n'arrête pas les autres. */
  async function overview(ctx) {
    const started = Date.now()
    const data = {}
    const errors = {}
    await Promise.all(OVERVIEW.map(async (name) => {
      const report = (pct, label, status = 'run') => ctx.module?.({ name, pct, label, status })
      report(0, 'Démarrage')
      try {
        data[name] = await scans[name]({}, { ...ctx, step: (pct, label) => report(Math.min(99, pct), label) })
        report(100, '', 'done')
      } catch (err) {
        if (ctx.signal?.aborted) return
        errors[name] = err.message
        report(100, err.message, 'error')
      }
    }))
    ctx.signal?.throwIfAborted()
    if (!Object.keys(data).length) throw new Error(Object.values(errors)[0])
    const { score, findings } = assess(data)
    const report = {
      date: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000), score, findings, errors,
      analysed: Object.values(data).reduce((n, d) => n + (d.analysed || 0), 0),
      pc: data.system && { os: data.system.os, maker: data.system.maker, model: data.system.model, cpu: data.system.cpu, ram: data.system.ram },
      volumes: data.storage?.volumes || [],
    }
    state.reports.add(report)
    return { report, data }
  }

  return {
    state, overview,
    scan: (name, params, ctx) => { if (!Object.hasOwn(scans, name)) throw new Error('Analyse inconnue.'); return scans[name](params || {}, ctx) },
    act: (name, params, ctx) => { if (!Object.hasOwn(actions, name)) throw new Error('Action inconnue.'); return actions[name](params || {}, { protect, ...ctx }) },
  }
}

module.exports = { createEngine, adminActions, OVERVIEW: ['storage', 'startup', 'drivers', 'security', 'updates', 'system'] }
