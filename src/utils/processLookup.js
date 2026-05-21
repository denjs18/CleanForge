import db from '../data/processKnowledge.json'

const CATEGORY_META = {
  system:      { label: 'Essentiel système', badge: '✅', color: '#22c55e', bg: '#052e16' },
  useful:      { label: 'Utile',             badge: '⚠️', color: '#f59e0b', bg: '#451a03' },
  unnecessary: { label: 'Inutile au démarrage', badge: '🗑️', color: '#ef4444', bg: '#450a0a' },
  gaming:      { label: 'Jeux / Loisirs',   badge: '🎮', color: '#a78bfa', bg: '#2e1065' },
  unknown:     { label: 'Inconnu',           badge: '❓', color: '#94a3b8', bg: '#1e293b' },
}

export function lookupProcess(name, command) {
  const candidates = [
    name,
    // extract exe from command path
    command && command.match(/([^\\/]+\.exe)/i)?.[1],
    // strip path, keep filename
    name && name.replace(/.*[\\/]/, ''),
  ].filter(Boolean).map(s => s.toLowerCase().trim())

  for (const key of candidates) {
    if (db[key]) return db[key]
    // partial match: key contains known db key or vice versa
    const found = Object.entries(db).find(([k]) => key.includes(k) || k.includes(key))
    if (found) return found[1]
  }
  return null
}

export function getCategoryMeta(category) {
  return CATEGORY_META[category] || CATEGORY_META.unknown
}

export function getProcessInfo(name, command) {
  const info = lookupProcess(name, command)
  if (!info) return { category: 'unknown', ...CATEGORY_META.unknown, descriptionFR: 'Programme inconnu. Vérifiez le chemin ci-dessous pour identifier s\'il est légitime.', safeToDisable: null, impactLevel: 'low', name: name || 'Inconnu' }
  return { ...info, ...getCategoryMeta(info.category) }
}
