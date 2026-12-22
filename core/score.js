'use strict'
// Transforme les mesures en constats. Chaque point retiré correspond à un
// constat affiché : la note s'explique toujours.
const { isUseless } = require('./knowledge')

const pct = (part, whole) => (whole > 0 ? Math.round((100 * part) / whole) : 0)
const s = (n, one, many) => `${n} ${n > 1 ? many : one}`
const go = (bytes) => `${(bytes / 1e9).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go`

function findings({ storage, startup, drivers, security, updates, system }) {
  const list = []
  const add = (level, points, page, title, detail) => list.push({ level, points, page, title, detail })

  for (const v of storage?.volumes || []) {
    const used = pct(v.size - v.free, v.size)
    if (used >= 95) add('bad', 20, 'nettoyage', `Le disque ${v.id} est presque plein (${used} %)`, `Il reste ${go(v.free)}. Windows peut ralentir ou refuser ses mises à jour.`)
    else if (used >= 85) add('warn', 8, 'nettoyage', `Le disque ${v.id} se remplit (${used} %)`, `Il reste ${go(v.free)}.`)
  }
  for (const d of storage?.disks || []) {
    if (d.health === 1 || d.health === 2) add('bad', 30, 'systeme', `Le disque « ${d.name} » signale une panne`, 'Sauvegardez vos fichiers importants dès maintenant sur un autre support.')
  }
  const cleanable = (storage?.items || []).filter((i) => !i.optional).reduce((n, i) => n + (i.size || 0), 0)
  if (cleanable > 5e9) add('warn', 4, 'nettoyage', `${go(cleanable)} de fichiers inutiles`, 'Fichiers temporaires et caches, que vos programmes recréent au besoin.')

  const active = (startup?.items || []).filter((i) => i.enabled)
  const useless = active.filter(isUseless)
  if (active.length > 15) add('warn', 10, 'applications', `${active.length} programmes se lancent avec Windows`, useless.length ? `${s(useless.length, 'peut être désactivé', 'peuvent être désactivés')} sans risque.` : 'Le démarrage s’en trouve ralenti.')
  else if (useless.length >= 3) add('warn', 5, 'applications', `${useless.length} programmes de démarrage superflus`, 'Vous pourrez toujours les ouvrir vous-même.')

  const unsigned = (drivers?.drivers || []).filter((d) => !d.signed)
  if (unsigned.length) add('warn', 6, 'materiel', s(unsigned.length, 'pilote non signé', 'pilotes non signés'), `Origine à vérifier : ${unsigned.slice(0, 3).map((d) => d.name).join(', ')}.`)

  if (security) {
    const others = security.antivirus.filter((a) => a.active)
    if (!others.length && security.defender && !security.defender.realtime) add('bad', 25, 'securite', 'Aucun antivirus actif', 'La protection en temps réel est coupée.')
    else if (security.defender?.realtime && security.defender.signatureAge > 7) add('warn', 8, 'securite', 'Antivirus pas à jour', `Dernière mise à jour il y a ${security.defender.signatureAge} jours.`)
    const off = security.firewall.filter((f) => !f.on)
    if (off.length) add('bad', 12, 'securite', 'Pare-feu désactivé', `Profils concernés : ${off.map((f) => f.name).join(', ')}.`)
    if (!security.uac) add('warn', 6, 'securite', 'Contrôle de compte désactivé', 'Un programme peut modifier Windows sans vous demander.')
  }
  if (updates?.updates.length) {
    const critical = updates.updates.filter((u) => u.critical).length
    add(critical ? 'bad' : 'warn', critical ? 12 : 4, 'securite', s(updates.updates.length, 'mise à jour à installer', 'mises à jour à installer'), critical ? `Dont ${s(critical, 'correctif de sécurité', 'correctifs de sécurité')}.` : 'Aucune n’est un correctif de sécurité.')
  }
  if (system?.rebootPending) add('warn', 3, 'systeme', 'Un redémarrage est attendu', 'Windows doit redémarrer pour finir une installation.')
  return list.sort((a, b) => b.points - a.points)
}

function assess(data) {
  const list = findings(data)
  return { score: Math.max(0, 100 - list.reduce((n, f) => n + f.points, 0)), findings: list }
}
module.exports = { assess }
