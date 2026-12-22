'use strict'
const db = require('./data/processes.json')

const names = Object.keys(db)
/** Fiche d'un programme connu, d'après son fichier .exe puis son nom exact. */
function lookup(name = '', command = '') {
  const exe = command.match(/([^\\/"]+\.exe)/i)?.[1]
  for (const c of [exe, name, `${name}.exe`]) {
    const key = c?.toLowerCase().trim()
    if (key && Object.hasOwn(db, key)) return db[key]
  }
  // « OneDriveSetup » ou « Spotify Web Helper » : le nom connu doit ouvrir le mot.
  const label = name.toLowerCase()
  const near = names.find((n) => { const base = n.replace(/\.exe$/, ''); return base.length >= 5 && label.startsWith(base) })
  return near ? db[near] : null
}
const isUseless = (item) => { const k = lookup(item.label || item.name, item.command); return !!k && ['unnecessary', 'gaming'].includes(k.category) && k.safeToDisable === true }

module.exports = { lookup, isUseless }
