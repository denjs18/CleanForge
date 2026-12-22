const nf = (n, d = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: d })

export const num = (n) => nf(n)
export const plural = (n, one, many) => `${nf(n)} ${n > 1 ? many : one}`
export function bytes(b) {
  if (b == null) return 'Inconnue'
  if (b < 1000) return `${nf(b)} o`
  if (b < 1e6) return `${nf(b / 1e3)} Ko`
  if (b < 1e9) return `${nf(b / 1e6)} Mo`
  if (b < 1e12) return `${nf(b / 1e9, 1)} Go`
  return `${nf(b / 1e12, 1)} To`
}
/** Mémoire vive : Windows la compte en puissances de deux. */
export const memory = (b) => (b >= 2 ** 30 ? `${nf(b / 2 ** 30, 1)} Go` : `${nf(b / 2 ** 20)} Mo`)
export const date = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : null)
export const dateTime = (d) => (d ? new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : null)
export function daysAgo(d) {
  const n = Math.floor((Date.now() - new Date(d)) / 86_400_000)
  return n <= 0 ? 'aujourd’hui' : n === 1 ? 'hier' : n < 60 ? `il y a ${n} jours` : n < 730 ? `il y a ${Math.round(n / 30.4)} mois` : `il y a ${Math.floor(n / 365)} ans`
}
export const seconds = (s) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`)
