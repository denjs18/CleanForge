export function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB'
  return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB'
}

export function formatDate(wmiDate) {
  if (!wmiDate) return 'Inconnue'
  // WMI date format: YYYYMMDDHHMMSS.mmmmmm±UUU
  if (typeof wmiDate === 'string' && wmiDate.length >= 8) {
    const y = wmiDate.slice(0, 4)
    const m = wmiDate.slice(4, 6)
    const d = wmiDate.slice(6, 8)
    return `${d}/${m}/${y}`
  }
  return wmiDate
}

export function formatDriverDate(d) {
  if (!d) return 'Inconnue'
  const s = String(d)
  if (s.length >= 8) {
    return `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}`
  }
  return d
}
