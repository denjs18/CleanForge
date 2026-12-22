'use strict'
const fs = require('node:fs/promises')
const path = require('node:path')

const { asArray, runScript } = require('./powershell')

const read = (file) => fs.readFile(file, 'utf8').catch(() => '')
const value = (text, key) => text.match(new RegExp(`"${key}"\\s+"([^"]*)"`, 'i'))?.[1]
const exists = (p) => fs.stat(p).then(() => true).catch(() => false)
const day = (seconds) => (Number(seconds) > 0 ? new Date(Number(seconds) * 1000).toISOString().slice(0, 10) : null)

/** Toutes les bibliothèques Steam, y compris celles des autres disques. */
async function steamGames(root) {
  if (!root) return []
  const base = path.normalize(root)
  const folders = await read(path.join(base, 'steamapps', 'libraryfolders.vdf'))
  const libraries = new Set([base, ...[...folders.matchAll(/"path"\s+"([^"]+)"/g)].map((m) => path.normalize(m[1].replaceAll('\\\\', '\\')))])
  const games = new Map()
  for (const lib of libraries) {
    const dir = path.join(lib, 'steamapps')
    for (const name of await fs.readdir(dir).catch(() => [])) {
      if (!/^appmanifest_\d+\.acf$/.test(name)) continue
      const text = await read(path.join(dir, name))
      const title = value(text, 'name')
      if (!title || /redistributable|steamworks|proton|steam linux/i.test(title)) continue
      games.set(name, { name: title, launcher: 'Steam', size: Number(value(text, 'SizeOnDisk')) || 0, lastPlayed: day(value(text, 'LastPlayed')), path: path.join(dir, 'common', value(text, 'installdir') || '') })
    }
  }
  return [...games.values()]
}

async function epicGames(dir) {
  const games = []
  for (const name of await fs.readdir(dir).catch(() => [])) {
    if (!name.endsWith('.item')) continue
    try {
      const m = JSON.parse(await read(path.join(dir, name)))
      if (m.DisplayName && m.bIsApplication !== false) games.push({ name: m.DisplayName, launcher: 'Epic Games', size: Number(m.InstallSize) || 0, lastPlayed: null, path: m.InstallLocation })
    } catch { /* fiche illisible */ }
  }
  return games
}

async function scan(_params, ctx) {
  const env = process.env
  const roots = await runScript('games', {}, { onStep: ctx.step, signal: ctx.signal })
  ctx.step(45, 'Bibliothèques Steam')
  const games = await steamGames(roots.steam)
  ctx.step(70, 'Epic Games, GOG et Battle.net')
  games.push(...await epicGames(path.join(env.ProgramData || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests')))
  for (const [list, launcher] of [[roots.gog, 'GOG'], [roots.blizzard, 'Battle.net']]) {
    for (const g of asArray(list)) if (g.name && g.path && await exists(g.path)) games.push({ ...g, launcher, size: 0, lastPlayed: null })
  }
  ctx.step(85, 'Xbox et Minecraft')
  for (const e of await fs.readdir('C:\\XboxGames', { withFileTypes: true }).catch(() => [])) {
    if (e.isDirectory() && e.name !== 'GameSave') games.push({ name: e.name, launcher: 'Xbox', size: 0, lastPlayed: null, path: path.join('C:\\XboxGames', e.name) })
  }
  const minecraft = path.join(env.APPDATA || '', '.minecraft')
  if (env.APPDATA && await exists(minecraft)) games.push({ name: 'Minecraft Java', launcher: 'Minecraft', size: 0, lastPlayed: null, path: minecraft })
  if (roots.bedrock) games.push({ name: 'Minecraft Bedrock', launcher: 'Minecraft', size: 0, lastPlayed: null, path: roots.bedrock })
  ctx.step(100, 'Terminé')
  return { games: games.sort((a, b) => b.size - a.size || a.name.localeCompare(b.name, 'fr')), analysed: games.length }
}

module.exports = { scan, steamGames, epicGames }
