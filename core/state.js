'use strict'
// Réglages et journal, enregistrés dans le dossier de l'application.
const { randomUUID } = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')

function open(dir) {
  fs.mkdirSync(dir, { recursive: true })
  const file = (name) => path.join(dir, name)

  function read(name, fallback) {
    try { return JSON.parse(fs.readFileSync(file(name), 'utf8')) } catch (err) {
      // Un fichier abîmé est mis de côté plutôt qu'écrasé.
      if (err instanceof SyntaxError) fs.renameSync(file(name), file(`${name}.illisible`))
      return fallback
    }
  }
  function write(name, data) {
    fs.writeFileSync(file(`${name}.tmp`), JSON.stringify(data, null, 2))
    fs.renameSync(file(`${name}.tmp`), file(name))
    return data
  }

  const journal = {
    list: () => read('journal.json', []),
    add(entry) {
      const full = { id: randomUUID(), date: new Date().toISOString(), ...entry }
      write('journal.json', [full, ...journal.list()].slice(0, 300))
      return full
    },
    get: (id) => journal.list().find((e) => e.id === id),
    markUndone: (id) => write('journal.json', journal.list().map((e) => (e.id === id ? { ...e, undoneAt: new Date().toISOString() } : e))),
  }
  return {
    journal,
    settings: { get: () => read('reglages.json', {}), set: (patch) => write('reglages.json', { ...read('reglages.json', {}), ...patch }) },
    reports: { list: () => read('bilans.json', []), add: (r) => write('bilans.json', [r, ...read('bilans.json', [])].slice(0, 30)) },
    game: { get: () => read('mode-jeu.json', null), set: (v) => write('mode-jeu.json', v) },
  }
}
module.exports = { open }
