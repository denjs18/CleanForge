'use strict'
// Rapport imprimable, mis en page pour lui-même et non copié de l'écran.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const go = (b) => `${(b / 1e9).toLocaleString('fr-FR', { maximumFractionDigits: 0 })} Go`
const day = (d) => new Date(d).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })
const NAMES = { storage: 'Stockage', startup: 'Démarrage', drivers: 'Pilotes', security: 'Sécurité', updates: 'Mises à jour', system: 'Système' }

module.exports = (report, journal) => {
  const bad = report.findings.filter((f) => f.level === 'bad')
  const warn = report.findings.filter((f) => f.level === 'warn')
  const list = (title, items) => (items.length ? `<h2>${title}</h2><ul>${items.map((f) => `<li><strong>${esc(f.title)}</strong><span>${esc(f.detail)}</span><em>−${f.points}</em></li>`).join('')}</ul>` : '')
  const errors = Object.entries(report.errors || {})
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Bilan CleanForge</title><style>
  body{font:11pt/1.45 'Segoe UI',sans-serif;color:#14202e;margin:0}
  header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid #4f8a00;padding-bottom:14px}
  h1{font-size:22pt;margin:0}h2{font-size:13pt;margin:26px 0 6px}
  .score{font-size:34pt;font-weight:700;line-height:1}.score small{font-size:12pt;font-weight:400}
  ul{list-style:none;margin:0;padding:0}li{display:grid;grid-template-columns:1fr auto;gap:0 16px;padding:8px 0;border-top:1px solid #ccd3da;break-inside:avoid}
  li span{grid-column:1;color:#4a5866}li em{grid-row:1;grid-column:2;font-style:normal}
  table{width:100%;border-collapse:collapse}td{padding:6px 0;border-top:1px solid #ccd3da}td+td{text-align:right}footer{margin-top:30px;color:#4a5866;font-size:9pt}</style>
  <header><div><h1>Bilan du PC</h1>${esc(day(report.date))}</div><div class="score">${report.score}<small> / 100</small></div></header>
  ${report.pc ? `<p>${esc([report.pc.maker, report.pc.model].filter(Boolean).join(' '))}<br>${esc(report.pc.os)}, ${esc(report.pc.cpu)}, ${Math.round(report.pc.ram / 2 ** 30) + ' Go'} de mémoire</p>` : ''}
  ${report.findings.length || errors.length ? '' : '<p><strong>Aucun problème trouvé.</strong></p>'}
  ${list('À traiter', bad)}${list('À améliorer', warn)}
  <h2>Disques</h2><table>${report.volumes.map((v) => `<tr><td>${esc(v.id)} ${esc(v.name || '')}</td><td>${go(v.free)} libres sur ${go(v.size)}</td></tr>`).join('')}</table>
  ${errors.length ? `<h2>Non vérifié</h2><p>${errors.map(([k, v]) => `${NAMES[k]} : ${esc(v)}`).join('<br>')}</p>` : ''}
  ${journal.length ? `<h2>Dernières actions de CleanForge</h2><table>${journal.slice(0, 12).map((e) => `<tr><td>${esc(e.label)}${e.undoneAt ? ' (annulé)' : ''}</td><td>${esc(new Date(e.date).toLocaleDateString('fr-FR'))}</td></tr>`).join('')}</table>` : ''}
  <footer>La note part de 100 ; chaque constat retire les points indiqués en face. ${report.analysed.toLocaleString('fr-FR')} éléments analysés en ${report.seconds} s.</footer></html>`
}
