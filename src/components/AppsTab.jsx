import { useState, useEffect, useCallback, useMemo } from 'react'
import { formatBytes, formatDate } from '../utils/format.js'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import ScanProgress from './ui/ScanProgress.jsx'
import { useAppMode } from '../contexts/AppModeContext.jsx'

const SCAN_STEPS = [
  { label: 'Lecture du registre HKLM Uninstall...', from: 0 },
  { label: 'Lecture du registre HKCU Uninstall...', from: 25 },
  { label: 'Analyse des tailles et dates...', from: 50 },
  { label: "Identification des apps inutilisées...", from: 75 },
]

export default function AppsTab({ addToast, onBadgeUpdate }) {
  const [apps, setApps] = useState([])
  const [loading, setLoading] = useState(false)
  const [scanReady, setScanReady] = useState(false)
  const [summary, setSummary] = useState('')
  const [filter, setFilter] = useState('')
  const [sortBy, setSortBy] = useState('size')
  const [view, setView] = useState('all')
  const [uninstalling, setUninstalling] = useState(null)

  const scan = useCallback(async () => {
    setLoading(true)
    setScanReady(false)
    setSummary('')
    try {
      const result = await window.api.appsScan()
      const arr = Array.isArray(result) ? result : []
      setApps(arr)
      const unused = arr.filter(a => a.unused).length
      onBadgeUpdate?.(unused)
      setSummary(`${arr.length} applications analysées`)
      setScanReady(true)
    } catch (e) {
      addToast('Erreur scan applications: ' + e.message, 'error')
      setLoading(false)
    }
  }, [addToast, onBadgeUpdate])

  useEffect(() => { scan() }, [scan])

  const handleUninstall = async (app) => {
    const ok = await window.api.confirm(
      'Désinstaller ' + app.name,
      `Êtes-vous sûr de vouloir désinstaller "${app.name}" (${app.publisher || 'éditeur inconnu'}) ?\n\nCette action est irréversible.`
    )
    if (!ok) return
    setUninstalling(app.name)
    try {
      await window.api.appsUninstall(app)
      addToast(`${app.name} désinstallé`, 'success')
      scan()
    } catch (e) {
      addToast('Erreur désinstallation: ' + e.message, 'error')
    } finally {
      setUninstalling(null)
    }
  }

  const displayed = useMemo(() => {
    let list = view === 'unused' ? apps.filter(a => a.unused) : apps
    if (filter) {
      const q = filter.toLowerCase()
      list = list.filter(a =>
        (a.name || '').toLowerCase().includes(q) ||
        (a.publisher || '').toLowerCase().includes(q)
      )
    }
    return [...list].sort((a, b) => {
      if (sortBy === 'size') return (b.size || 0) - (a.size || 0)
      if (sortBy === 'date') return new Date(b.installDate || 0) - new Date(a.installDate || 0)
      return (a.name || '').localeCompare(b.name || '')
    })
  }, [apps, filter, sortBy, view])

  const unusedCount = apps.filter(a => a.unused).length
  const totalUnusedSize = apps.filter(a => a.unused).reduce((s, a) => s + (a.size || 0), 0)

  const tips = useMemo(() => {
    if (apps.length === 0) return []
    const t = []
    if (unusedCount >= 5) t.push({
      level: 'warning',
      title: `${unusedCount} applications inutilisées depuis 6+ mois`,
      body: `Ces applications n'ont pas été utilisées depuis au moins 6 mois et occupent ${formatBytes(totalUnusedSize)}. Désinstallez celles dont vous n'avez plus besoin pour libérer de l'espace et accélérer votre PC.`,
    })
    else if (unusedCount > 0) t.push({
      level: 'info',
      title: `${unusedCount} application(s) peu utilisée(s)`,
      body: `Quelques applications semblent inactives depuis longtemps. Vérifiez si vous en avez encore besoin.`,
    })
    else t.push({
      level: 'good',
      title: 'Applications à jour',
      body: `Toutes vos applications semblent être utilisées régulièrement. Votre système est propre.`,
    })
    return t
  }, [apps, unusedCount, totalUnusedSize])

  const { mode } = useAppMode()

  if (mode === 'simple') {
    const unusedApps = apps.filter(a => a.unused)
    return (
      <TabLayout title="Applications" icon="📦" onRefresh={scan} loading={loading}>
        <div style={{ maxWidth: 560 }}>
          {unusedApps.length > 0 ? (
            <div style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid var(--warning)', borderRadius: 12, padding: '14px 18px', marginBottom: 20, fontSize: 14, color: 'var(--warning)', fontWeight: 600 }}>
              🗑️ {unusedApps.length} logiciel{unusedApps.length > 1 ? 's inutilisés' : ' inutilisé'} — tu pourrais libérer {formatBytes(totalUnusedSize)}
            </div>
          ) : (
            <div style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid var(--success)', borderRadius: 12, padding: '14px 18px', marginBottom: 20, fontSize: 14, color: 'var(--success)', fontWeight: 600 }}>
              ✅ Tous tes logiciels semblent être utilisés régulièrement
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(unusedApps.length > 0 ? unusedApps : apps.slice(0, 10)).map((app, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10 }}>
                <span style={{ fontSize: 22 }}>📦</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{app.name}</div>
                  {app.size > 0 && <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Taille : {formatBytes(app.size)}</div>}
                </div>
                {app.uninstallString && (
                  <button onClick={() => handleUninstall(app)} disabled={uninstalling === app.name}
                    style={{ padding: '6px 12px', background: 'transparent', border: '1px solid var(--danger)', color: 'var(--danger)', borderRadius: 8, fontWeight: 600, fontSize: 12, flexShrink: 0 }}>
                    {uninstalling === app.name ? '…' : 'Désinstaller'}
                  </button>
                )}
              </div>
            ))}
          </div>
          <button onClick={() => { window.api.appsOpenPrograms(); addToast('Logiciels installés ouverts', 'info') }}
            style={{ marginTop: 16, padding: '10px 20px', background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text-muted)', borderRadius: 8, fontWeight: 500, fontSize: 13 }}>
            📋 Voir tous mes logiciels
          </button>
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Applications" icon="📦" onRefresh={scan} loading={loading}>
      {loading && <ScanProgress steps={SCAN_STEPS} ready={scanReady} onDone={() => setLoading(false)} summary={summary} />}
      {!loading && <TipsPanel tips={tips} />}

      {/* Stats */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
        <Chip label="Total" value={apps.length} color="var(--accent)" />
        <Chip label="Inutilisées" value={unusedCount} color={unusedCount > 0 ? 'var(--warning)' : 'var(--success)'} />
        {unusedCount > 0 && (
          <Chip label="Espace récupérable" value={formatBytes(totalUnusedSize)} color="var(--danger)" />
        )}
        <button
          onClick={() => { window.api.appsOpenPrograms(); addToast('Programmes et fonctionnalités ouvert', 'info') }}
          style={{ marginLeft: 'auto', padding: '6px 14px', background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text-muted)', borderRadius: 'var(--radius)', fontSize: 12 }}
        >
          ⚙️ Programmes Windows
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          type="text"
          placeholder="Rechercher une application…"
          value={filter}
          onChange={e => setFilter(e.target.value)}
          style={{ flex: 1, minWidth: 200, padding: '7px 12px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', color: 'var(--text)', fontSize: 13, outline: 'none' }}
        />
        <ViewToggle value={view} onChange={setView} options={[
          { id: 'all', label: `Toutes (${apps.length})` },
          { id: 'unused', label: `Inutilisées (${unusedCount})`, warn: unusedCount > 0 },
        ]} />
        <select
          value={sortBy}
          onChange={e => setSortBy(e.target.value)}
          style={{ padding: '7px 10px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', color: 'var(--text)', fontSize: 12 }}
        >
          <option value="size">Trier par taille</option>
          <option value="date">Trier par date</option>
          <option value="name">Trier par nom</option>
        </select>
      </div>

      {/* Table */}
      <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ background: 'var(--surface2)', borderBottom: '1px solid var(--border)' }}>
              {['Application', 'Éditeur', 'Taille', 'Installée le', 'Statut', ''].map(h => (
                <th key={h} style={{ padding: '9px 12px', textAlign: 'left', fontWeight: 600, color: 'var(--text-dim)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayed.length === 0 ? (
              <tr><td colSpan={6} style={{ padding: 24, textAlign: 'center', color: 'var(--text-dim)' }}>
                {loading ? 'Chargement…' : 'Aucune application trouvée'}
              </td></tr>
            ) : displayed.slice(0, 300).map((app, i) => (
              <tr key={i} style={{ borderBottom: '1px solid var(--border)', background: app.unused ? 'rgba(234,179,8,0.05)' : 'transparent' }}>
                <td style={{ padding: '8px 12px', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 500 }} title={app.name}>
                  {app.name || '—'}
                </td>
                <td style={{ padding: '8px 12px', color: 'var(--text-muted)', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {app.publisher || '—'}
                </td>
                <td style={{ padding: '8px 12px', color: app.size > 0 ? 'var(--text)' : 'var(--text-dim)', whiteSpace: 'nowrap' }}>
                  {app.size > 0 ? formatBytes(app.size) : '—'}
                </td>
                <td style={{ padding: '8px 12px', color: 'var(--text-dim)', fontSize: 11, whiteSpace: 'nowrap' }}>
                  {app.installDate ? formatDate(app.installDate) : '—'}
                </td>
                <td style={{ padding: '8px 12px' }}>
                  {app.unused ? (
                    <span style={{ padding: '2px 7px', borderRadius: 4, fontSize: 10, fontWeight: 700, background: 'rgba(242,185,75,0.12)', color: 'var(--warning)' }}>
                      Inutilisée
                    </span>
                  ) : (
                    <span style={{ padding: '2px 7px', borderRadius: 4, fontSize: 10, fontWeight: 600, background: 'var(--surface2)', color: 'var(--text-dim)' }}>
                      Active
                    </span>
                  )}
                </td>
                <td style={{ padding: '8px 12px' }}>
                  {app.uninstallString && (
                    <button
                      onClick={() => handleUninstall(app)}
                      disabled={uninstalling === app.name}
                      style={{
                        padding: '4px 10px',
                        background: uninstalling === app.name ? 'var(--surface2)' : 'transparent',
                        border: '1px solid var(--danger)',
                        color: 'var(--danger)',
                        borderRadius: 'var(--radius)',
                        fontSize: 11,
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      {uninstalling === app.name ? '…' : 'Désinstaller'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {displayed.length > 300 && (
          <div style={{ padding: '8px 12px', color: 'var(--text-dim)', fontSize: 12, textAlign: 'center' }}>
            Affichage limité à 300 résultats · filtrez pour en voir plus
          </div>
        )}
      </div>
    </TabLayout>
  )
}

function Chip({ label, value, color }) {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '8px 14px', display: 'flex', gap: 8, alignItems: 'center' }}>
      <span style={{ fontSize: 16, fontWeight: 700, color }}>{value}</span>
      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{label}</span>
    </div>
  )
}

function ViewToggle({ value, onChange, options }) {
  return (
    <div style={{ display: 'flex', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', overflow: 'hidden' }}>
      {options.map(o => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          style={{
            padding: '7px 12px',
            background: value === o.id ? 'var(--surface2)' : 'transparent',
            color: value === o.id ? (o.warn ? 'var(--warning)' : 'var(--text)') : 'var(--text-muted)',
            fontWeight: value === o.id ? 600 : 400,
            fontSize: 12,
            borderRight: '1px solid var(--border)',
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
