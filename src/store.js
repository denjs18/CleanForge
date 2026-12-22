// État partagé : résultats des analyses (gardés d'une rubrique à l'autre),
// avancement en direct et messages.
import { useCallback, useEffect, useSyncExternalStore } from 'react'

const api = window.cleanforge
const state = { scans: {}, app: null, toasts: [], confirm: null, busy: {} }
const listeners = new Set()
let version = 0
let nextId = 1
const emit = () => { version += 1; listeners.forEach((l) => l()) }
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l) }
export const useStore = () => { useSyncExternalStore(subscribe, () => version); return state }

const jobs = new Map()
api.onProgress(({ job, module, ...step }) => {
  const update = jobs.get(job)
  if (update) { update(module ? { module } : step); emit() }
})

export async function refreshApp() { state.app = await api.state(); emit() }

const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const entry = (name) => (state.scans[name] ||= { status: 'idle', data: null, error: null, pct: 0, label: '', modules: {} })

/** Lance une analyse. `quiet` rafraîchit sans barre, après une action. */
export async function runScan(name, params = {}, { quiet = false } = {}) {
  const e = entry(name)
  if (e.status === 'running') return
  const job = nextId++
  const started = Date.now()
  if (!quiet) Object.assign(e, { status: 'running', job, started, pct: 0, label: 'Préparation', error: null, modules: {} })
  jobs.set(job, ({ module, pct, label }) => {
    if (quiet) return
    if (module) {
      e.modules = { ...e.modules, [module.name]: module }
      e.pct = Math.round(Object.values(e.modules).reduce((n, m) => n + m.pct, 0) / 6)
    } else { e.pct = Math.max(e.pct, pct); e.label = label }
  })
  emit()
  try {
    const result = name === 'overview' ? await api.overview(job) : await api.scan(job, name, params)
    const took = Math.max(1, Math.round((Date.now() - started) / 1000))
    if (name === 'overview') {
      for (const [k, d] of Object.entries(result.data)) Object.assign(entry(k), { status: 'done', data: d, error: null, took })
      e.pct = 100
      await refreshApp()
    }
    if (!quiet) {
      // La barre reste pleine une seconde avant de laisser place aux résultats.
      Object.assign(e, { status: 'finished', pct: 100, label: 'Terminé', took })
      emit()
      await wait(1000)
    }
    Object.assign(e, { status: 'done', data: name === 'overview' ? result.report : result, params, error: null })
  } catch (err) {
    if (!quiet) Object.assign(e, err.message === 'Annulé.' ? { status: e.data ? 'done' : 'idle' } : { status: e.data ? 'done' : 'error', error: err.message })
  } finally { jobs.delete(job); emit() }
}

export const cancelScan = (name) => api.cancel(entry(name).job)

export function useScan(name, { auto = true } = {}) {
  useStore()
  const scan = entry(name)
  useEffect(() => { if (auto && scan.status === 'idle') runScan(name) }, [name, auto, scan.status === 'idle'])
  const run = useCallback((params, options) => runScan(name, params, options), [name])
  return { ...scan, run, cancel: () => cancelScan(name) }
}

export function toast(text, { kind = 'ok', undo } = {}) {
  const id = nextId++
  state.toasts = [...state.toasts.slice(-2), { id, text, kind, undo }]
  emit()
  setTimeout(() => dismiss(id), kind === 'error' ? 12_000 : undo ? 9000 : 5000)
}
export const dismiss = (id) => { state.toasts = state.toasts.filter((t) => t.id !== id); emit() }

export const confirm = (options) => new Promise((resolve) => {
  state.confirm = { ...options, answer: (v) => { state.confirm = null; emit(); resolve(v) } }
  emit()
})

/**
 * Exécute une action. Renvoie son résultat, ou null si elle a échoué (le motif
 * est alors affiché). `after` : analyses à rafraîchir.
 */
export async function act(name, params, { key = name, done, after = [], progress = false } = {}) {
  if (state.busy[key]) return null
  const job = nextId++
  state.busy = { ...state.busy, [key]: { pct: 0, label: '', job, progress } }
  jobs.set(job, (step) => { state.busy = { ...state.busy, [key]: { ...state.busy[key], ...step } } })
  emit()
  try {
    const result = await api.act(job, name, params)
    const text = typeof done === 'function' ? done(result) : done
    const undo = result?.undo && (async () => { if (await act('journal.undo', { id: result.undo }, { done: 'Annulé.', after })) return true })
    if (text) toast(text, { undo })
    await Promise.all([refreshApp(), ...after.filter((s) => entry(s).data).map((s) => runScan(s, entry(s).params, { quiet: true }))])
    return result ?? {}
  } catch (err) {
    toast(err.message, { kind: err.message === 'Annulé.' ? 'ok' : 'error' })
    refreshApp()
    return null
  } finally {
    jobs.delete(job)
    const { [key]: _gone, ...rest } = state.busy
    state.busy = rest
    emit()
  }
}
export const useBusy = (key) => useStore().busy[key]
export const cancelAct = (busy) => api.cancel(busy.job)
export const { pickFolder, savePdf } = api
