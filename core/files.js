'use strict'
// Parcours, mesure et suppression de fichiers. Les liens ne sont jamais
// suivis : un raccourci placé dans un dossier temporaire ne peut pas conduire
// à effacer autre chose.
const fs = require('node:fs/promises')
const path = require('node:path')

const HOUR = 3_600_000

async function* walk(root, { skip = () => false, signal, onDenied } = {}) {
  const queue = [root]
  while (queue.length) {
    signal?.throwIfAborted()
    const batch = queue.splice(0, 16)
    const listings = await Promise.all(batch.map((dir) => fs.readdir(dir, { withFileTypes: true }).catch((err) => {
      if (['EPERM', 'EACCES'].includes(err.code)) onDenied?.(dir)
      return []
    })))
    for (const [i, entries] of listings.entries()) {
      const files = []
      for (const entry of entries) {
        const full = path.join(batch[i], entry.name)
        if (entry.isSymbolicLink() || skip(full)) continue
        if (entry.isDirectory()) queue.push(full)
        else if (entry.isFile()) files.push(full)
      }
      for (let k = 0; k < files.length; k += 64) {
        const stats = await Promise.all(files.slice(k, k + 64).map((f) => fs.lstat(f).then((s) => ({ path: f, stat: s })).catch(() => null)))
        for (const found of stats) if (found) yield found
      }
    }
  }
}

async function measure(root, options = {}) {
  let size = 0
  let count = 0
  let denied = false
  const oldest = options.minAge ? Date.now() - options.minAge : Infinity
  for await (const { stat } of walk(root, { ...options, onDenied: (dir) => { if (dir === root) denied = true } })) {
    if (stat.mtimeMs > oldest) continue
    size += stat.size
    count += 1
  }
  return { size, count, denied }
}

/** Supprime le contenu d'un dossier et rapporte ce qui a réellement disparu. */
async function clean(root, { minAge = 0, protect = [], signal, onProgress } = {}) {
  const guarded = protect.filter(Boolean).map((p) => path.resolve(p).toLowerCase())
  const isGuarded = (p) => {
    const full = path.resolve(p).toLowerCase()
    return guarded.some((g) => full === g || full.startsWith(g + path.sep))
  }
  const limit = Date.now() - minAge
  let freed = 0
  let removed = 0
  let kept = 0
  for await (const { path: file, stat } of walk(root, { skip: isGuarded, signal })) {
    if (stat.mtimeMs > limit) continue
    try {
      await fs.unlink(file)
      if (stat.nlink <= 1) freed += stat.size
      removed += 1
      if (removed % 50 === 0) onProgress?.(freed)
    } catch { kept += 1 } // fichier utilisé par un programme ouvert
  }
  await pruneEmpty(root, limit, isGuarded)
  return { freed, removed, kept }
}

async function pruneEmpty(dir, limit, isGuarded, top = true) {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => [])
  for (const e of entries) {
    const full = path.join(dir, e.name)
    if (e.isDirectory() && !e.isSymbolicLink() && !isGuarded(full)) await pruneEmpty(full, limit, isGuarded, false)
  }
  if (top) return
  const stat = await fs.lstat(dir).catch(() => null)
  // rmdir refuse de lui-même un dossier non vide.
  if (stat && Math.min(stat.birthtimeMs || stat.mtimeMs, stat.mtimeMs) <= limit) await fs.rmdir(dir).catch(() => {})
}

module.exports = { HOUR, walk, measure, clean }
