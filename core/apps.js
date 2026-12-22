'use strict'
const { asArray, runScript } = require('./powershell')

const rot13 = (s) => s.replace(/[a-z]/gi, (c) => String.fromCharCode((c <= 'Z' ? 90 : 122) >= c.charCodeAt(0) + 13 ? c.charCodeAt(0) + 13 : c.charCodeAt(0) - 13))
const FOLDERS = {
  '{6D809377-6AF0-444B-8957-A3773F02200E}': 'C:\\Program Files',
  '{7C5A40EF-A0FB-4BFC-874A-C0F2E0B9FA8E}': 'C:\\Program Files (x86)',
  '{F38BF404-1D43-42F2-9305-67DE0B28FC23}': 'C:\\Windows',
}
const words = (s) => s.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/\b(x64|x86|64-bit|32-bit|version|edition)\b/g, ' ').replace(/[\d.]+$/, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Rapproche les ouvertures notées par Windows des applications installées. */
function lastUses(apps, used) {
  const seen = used.map((u) => {
    const decoded = rot13(u.name).replace(/^\{[0-9A-F-]{36}\}/i, (g) => FOLDERS[g.toUpperCase()] || g)
    return { path: decoded.toLowerCase(), name: words(decoded.split('\\').pop().replace(/\.(lnk|exe)$/i, '')), at: u.at }
  })
  return apps.map((app) => {
    const dir = (app.location || app.icon.replace(/^"|"?(,-?\d+)?$/g, '').replace(/\\[^\\]*$/, '')).replace(/^"|"$/g, '').replace(/\\+$/, '').toLowerCase()
    const name = words(app.name)
    // Un dossier trop court (C:\, C:\Program Files) désignerait tout le PC.
    const precise = dir.split('\\').length >= 3
    const dates = seen.filter((u) => (precise && u.path.startsWith(`${dir}\\`)) || (name.length > 2 && u.name === name)).map((u) => u.at)
    return { ...app, lastUsed: dates.length ? dates.sort().at(-1) : null }
  })
}

async function scan(_params, ctx) {
  const data = await runScript('apps', {}, { onStep: ctx.step, signal: ctx.signal })
  const unique = new Map()
  for (const a of asArray(data.apps)) {
    const key = `${a.name}|${a.version}`
    if (!unique.has(key) || (!unique.get(key).removable && a.removable)) unique.set(key, a)
  }
  const day = (s) => (/^\d{8}$/.test(s) ? `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6)}` : null)
  const apps = lastUses([...unique.values()].map((a) => ({ ...a, installed: day(a.installed) })), asArray(data.used))
    .map(({ location, icon, ...a }) => a).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  ctx.step(100, 'Terminé')
  return { apps, analysed: apps.length }
}

module.exports = { scan, lastUses, rot13 }
