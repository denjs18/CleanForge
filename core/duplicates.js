'use strict'
const { createHash } = require('node:crypto')
const fs = require('node:fs')
const fsp = require('node:fs/promises')
const path = require('node:path')

const { walk } = require('./files')

const MIN_SIZE = 4096
const HEAD = 64 * 1024
const SKIP = new Set(['node_modules', '.git', '$recycle.bin', 'system volume information', 'windows', 'program files', 'program files (x86)', 'programdata', 'appdata'])

function hash(file, signal, end) {
  return new Promise((resolve, reject) => {
    const h = createHash('sha256')
    fs.createReadStream(file, { end, signal }).on('data', (d) => h.update(d)).on('end', () => resolve(h.digest('hex'))).on('error', reject)
  })
}

async function groupBy(files, key) {
  const map = new Map()
  for (const f of files) {
    const k = await key(f)
    if (k == null) continue
    if (map.has(k)) map.get(k).push(f)
    else map.set(k, [f])
  }
  return [...map.values()].filter((g) => g.length > 1)
}

const looksLikeCopy = (name) => /(\(\d+\)|copie|copy)/i.test(name)
/** L'original probable : un nom sans « copie » ni « (1) », puis le plus ancien. */
const byOrigin = (a, b) => looksLikeCopy(a.name) - looksLikeCopy(b.name) || a.modified - b.modified || a.path.length - b.path.length

async function scan({ root }, ctx) {
  if (!root) throw new Error('Choisissez un dossier.')
  const top = path.resolve(root)
  const files = []
  const ids = new Set()
  const skip = (p) => SKIP.has(path.basename(p).toLowerCase())
  ctx.step(2, 'Liste des fichiers')
  for await (const { path: file, stat } of walk(top, { skip, signal: ctx.signal })) {
    // Un fichier OneDrive « en ligne seulement » n'occupe rien : le lire le téléchargerait.
    if (stat.size < MIN_SIZE || stat.blocks === 0) continue
    const id = `${stat.dev}:${stat.ino}`
    if (stat.ino && ids.has(id)) continue // deux noms pour un même fichier : rien à gagner
    ids.add(id)
    files.push({ path: file, name: path.basename(file), size: stat.size, modified: stat.mtimeMs })
    if (files.length % 2000 === 0) ctx.step(Math.min(28, 2 + files.length / 2000), `${files.length} fichiers trouvés`)
  }
  const sameSize = await groupBy(files, (f) => f.size)
  const work = sameSize.flat().reduce((n, f) => n + Math.min(f.size, HEAD) + f.size, 0) || 1
  let done = 0
  const progress = (n) => { done += n; ctx.step(30 + Math.round((68 * done) / work), 'Comparaison des contenus') }

  const groups = []
  for (const candidates of sameSize) {
    const near = await groupBy(candidates, async (f) => { const h = await hash(f.path, ctx.signal, HEAD - 1).catch(() => null); progress(Math.min(f.size, HEAD)); return h })
    const kept = new Set(near.flat())
    progress(candidates.filter((f) => !kept.has(f)).reduce((n, f) => n + f.size, 0))
    for (const g of near) {
      const same = await groupBy(g, async (f) => { const h = f.size <= HEAD ? 'petit' : await hash(f.path, ctx.signal).catch(() => null); progress(f.size); return h })
      for (const s of same) groups.push({ size: s[0].size, files: s.sort(byOrigin) })
    }
    ctx.signal?.throwIfAborted()
  }
  groups.sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1))
  ctx.step(100, 'Terminé')
  return { root: top, groups, recoverable: groups.reduce((n, g) => n + g.size * (g.files.length - 1), 0), analysed: files.length }
}

/**
 * Met des copies à la corbeille. Avant chaque fichier, on vérifie qu'un exemplaire
 * identique, non sélectionné, existe toujours.
 */
async function remove({ groups }, ctx) {
  let freed = 0
  let removed = 0
  const failed = []
  const total = groups.reduce((n, g) => n + g.remove.length, 0)
  for (const g of groups) {
    const drop = new Set(g.remove.map((p) => path.resolve(p)))
    if (drop.has(path.resolve(g.keep))) throw new Error('Un exemplaire de chaque fichier doit être gardé.')
    const reference = await hash(g.keep, ctx.signal).catch(() => null)
    for (const file of drop) {
      ctx.step(Math.round((100 * (removed + failed.length)) / total), path.basename(file))
      try {
        if (!reference || await hash(file, ctx.signal) !== reference) throw new Error('Le fichier a changé depuis l’analyse.')
        const { size } = await fsp.lstat(file)
        await ctx.trash(file)
        freed += size
        removed += 1
      } catch (err) { failed.push({ path: file, reason: err.message }) }
    }
  }
  return { freed, removed, failed }
}

module.exports = { scan, remove }
