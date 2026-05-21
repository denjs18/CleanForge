import { useState, useCallback, useMemo } from 'react'
import { formatBytes, formatDate } from '../utils/format.js'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import { useAppMode } from '../contexts/AppModeContext.jsx'

export default function DuplicatesTab({ addToast, onBadgeUpdate }) {
  const [folder, setFolder] = useState('')
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [selected, setSelected] = useState({})

  const handlePickFolder = async () => {
    try {
      const result = await window.api.duplicatesPickFolder()
      if (result) {
        setFolder(result)
        setGroups([])
        setSelected({})
      }
    } catch (e) {
      addToast('Erreur sélection dossier: ' + e.message, 'error')
    }
  }

  const handleScan = useCallback(async () => {
    if (!folder) {
      addToast('Sélectionnez d\'abord un dossier', 'info')
      return
    }
    setLoading(true)
    setGroups([])
    setSelected({})
    try {
      const result = await window.api.duplicatesScan(folder)
      const arr = Array.isArray(result) ? result : []
      setGroups(arr)
      const totalDupes = arr.reduce((s, g) => s + g.files.length - 1, 0)
      onBadgeUpdate?.(totalDupes)
      if (arr.length === 0) addToast('Aucun doublon trouvé', 'success')
      else {
        const initSel = {}
        arr.forEach((g, gi) => {
          g.files.forEach((f, fi) => {
            if (fi > 0) initSel[`${gi}-${fi}`] = true
          })
        })
        setSelected(initSel)
      }
    } catch (e) {
      addToast('Erreur scan doublons: ' + e.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [folder, addToast, onBadgeUpdate])

  const toggleFile = (key) => {
    setSelected(prev => ({ ...prev, [key]: !prev[key] }))
  }

  const selectedPaths = useMemo(() => {
    const paths = []
    groups.forEach((g, gi) => {
      g.files.forEach((f, fi) => {
        if (selected[`${gi}-${fi}`]) paths.push(f.path)
      })
    })
    return paths
  }, [groups, selected])

  const selectedSize = useMemo(() => {
    let total = 0
    groups.forEach((g, gi) => {
      g.files.forEach((f, fi) => {
        if (selected[`${gi}-${fi}`]) total += f.size || 0
      })
    })
    return total
  }, [groups, selected])

  const totalRecoverable = useMemo(() =>
    groups.reduce((s, g) => s + (g.size || 0) * (g.files.length - 1), 0),
    [groups]
  )

  const handleDelete = async () => {
    if (selectedPaths.length === 0) return
    const ok = await window.api.confirm(
      'Supprimer les doublons',
      `Supprimer définitivement ${selectedPaths.length} fichier(s) (${formatBytes(selectedSize)}) ?\n\nCette action est irréversible.`
    )
    if (!ok) return
    setDeleting(true)
    try {
      const result = await window.api.duplicatesDelete(selectedPaths)
      addToast(`${result.deleted} fichier(s) supprimé(s) — ${formatBytes(result.freed)} libérés`, 'success')
      await handleScan()
    } catch (e) {
      addToast('Erreur suppression: ' + e.message, 'error')
    } finally {
      setDeleting(false)
    }
  }

  const tips = useMemo(() => {
    const t = []
    if (groups.length === 0 && !loading) {
      t.push({
        level: 'info',
        title: 'Nettoyage des doublons',
        body: 'Cet outil compare les fichiers par contenu (hash MD5) pour trouver des copies exactes. Sélectionnez un dossier comme Téléchargements ou Photos et lancez le scan.',
      })
    } else if (groups.length > 0) {
      t.push({
        level: 'warning',
        title: `${groups.length} groupe(s) de doublons — ${formatBytes(totalRecoverable)} récupérables`,
        body: `Des copies exactes ont été détectées. Par défaut, le fichier le plus récent de chaque groupe est conservé. Vérifiez la sélection avant de supprimer.`,
      })
    }
    return t
  }, [groups, loading, totalRecoverable])

  const { mode } = useAppMode()

  if (mode === 'simple') {
    return (
      <TabLayout title="Fichiers en double" icon="🔍" onRefresh={folder ? handleScan : undefined} loading={loading}>
        <div style={{ maxWidth: 520 }}>
          <div style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 16, lineHeight: 1.6 }}>
            Trouve et supprime les copies de fichiers qui occupent de la place inutilement (photos, documents, téléchargements).
          </div>
          <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, padding: '10px 14px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, color: folder ? 'var(--text)' : 'var(--text-dim)', fontSize: 13, fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {folder || 'Aucun dossier sélectionné'}
            </div>
            <button onClick={handlePickFolder} style={{ padding: '10px 18px', background: 'var(--accent)', color: '#fff', borderRadius: 10, fontWeight: 600, fontSize: 14 }}>
              📁 Choisir
            </button>
          </div>
          {folder && (
            <button onClick={handleScan} disabled={loading}
              style={{ width: '100%', padding: '14px 24px', background: loading ? 'var(--surface2)' : 'var(--success)', color: '#fff', borderRadius: 50, fontWeight: 700, fontSize: 15, marginBottom: 20 }}>
              {loading ? '🔍 Recherche en cours…' : '🔍 Chercher les doublons'}
            </button>
          )}
          {groups.length > 0 && (
            <>
              <div style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid var(--warning)', borderRadius: 12, padding: '14px 18px', marginBottom: 16, fontSize: 14 }}>
                <strong style={{ color: 'var(--warning)' }}>{groups.length} groupe(s) de fichiers identiques</strong> trouvés.
                Tu peux libérer <strong>{formatBytes(totalRecoverable)}</strong> en supprimant les doublons.
              </div>
              <button onClick={handleDelete} disabled={deleting || selectedPaths.length === 0}
                style={{ width: '100%', padding: '14px 24px', background: selectedPaths.length === 0 ? 'var(--surface2)' : 'var(--danger)', color: '#fff', borderRadius: 50, fontWeight: 700, fontSize: 15 }}>
                {deleting ? '🗑 Suppression…' : `🗑 Supprimer les doublons (${selectedPaths.length} fichiers)`}
              </button>
            </>
          )}
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Doublons" icon="🔍" onRefresh={folder ? handleScan : undefined} loading={loading}>
      <TipsPanel tips={tips} />

      {/* Folder picker */}
      <div style={{ display: 'flex', gap: 10, marginBottom: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{
          flex: 1, padding: '8px 14px', background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 'var(--radius)', color: folder ? 'var(--text)' : 'var(--text-dim)', fontSize: 13, fontFamily: 'monospace',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>
          {folder || 'Aucun dossier sélectionné'}
        </div>
        <button
          onClick={handlePickFolder}
          style={{ padding: '8px 16px', background: 'var(--accent)', color: '#fff', borderRadius: 'var(--radius)', fontWeight: 600, fontSize: 13 }}
        >
          📁 Choisir un dossier
        </button>
        <button
          onClick={handleScan}
          disabled={!folder || loading}
          style={{ padding: '8px 16px', background: folder ? 'var(--success)' : 'var(--surface2)', color: '#fff', borderRadius: 'var(--radius)', fontWeight: 600, fontSize: 13, opacity: !folder ? 0.5 : 1 }}
        >
          {loading ? 'Scan en cours…' : '🔍 Scanner'}
        </button>
      </div>

      {/* Summary */}
      {groups.length > 0 && (
        <>
          <div style={{ display: 'flex', gap: 12, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
            <Chip label="Groupes de doublons" value={groups.length} color="var(--warning)" />
            <Chip label="Récupérable" value={formatBytes(totalRecoverable)} color="var(--success)" />
            <Chip label="Sélectionnés" value={formatBytes(selectedSize)} color="var(--danger)" />
            <button
              onClick={handleDelete}
              disabled={deleting || selectedPaths.length === 0}
              style={{
                marginLeft: 'auto', padding: '8px 16px',
                background: selectedPaths.length === 0 ? 'var(--surface2)' : 'var(--danger)',
                color: '#fff', borderRadius: 'var(--radius)', fontWeight: 600, fontSize: 13,
              }}
            >
              {deleting ? 'Suppression…' : `🗑 Supprimer (${selectedPaths.length})`}
            </button>
          </div>

          {/* Groups */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {groups.map((group, gi) => (
              <div key={gi} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
                <div style={{ padding: '8px 14px', background: 'var(--surface2)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-dim)', fontFamily: 'monospace' }}>
                    {group.files.length} fichiers identiques · {formatBytes(group.size)} chacun
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--text-dim)', marginLeft: 'auto' }}>
                    Économie potentielle : {formatBytes(group.size * (group.files.length - 1))}
                  </span>
                </div>
                {group.files.map((file, fi) => (
                  <label key={fi} style={{
                    display: 'flex', alignItems: 'center', gap: 10, padding: '8px 14px',
                    borderBottom: fi < group.files.length - 1 ? '1px solid var(--border)' : 'none',
                    cursor: fi === 0 ? 'default' : 'pointer',
                    background: fi === 0 ? 'rgba(34,197,94,0.04)' : selected[`${gi}-${fi}`] ? 'rgba(239,68,68,0.04)' : 'transparent',
                  }}>
                    <input
                      type="checkbox"
                      checked={fi === 0 ? false : !!selected[`${gi}-${fi}`]}
                      disabled={fi === 0}
                      onChange={() => fi > 0 && toggleFile(`${gi}-${fi}`)}
                      style={{ accentColor: 'var(--danger)', width: 13, height: 13 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-muted)' }} title={file.path}>
                        {file.path}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 2 }}>
                        {file.created ? formatDate(file.created) : ''}
                      </div>
                    </div>
                    {fi === 0 && (
                      <span style={{ fontSize: 10, padding: '2px 6px', background: 'rgba(63,174,106,0.12)', color: 'var(--success)', borderRadius: 4, fontWeight: 700, flexShrink: 0 }}>
                        CONSERVER
                      </span>
                    )}
                  </label>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </TabLayout>
  )
}

function Chip({ label, value, color }) {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '8px 14px', display: 'flex', gap: 8, alignItems: 'center' }}>
      <span style={{ fontSize: 14, fontWeight: 700, color }}>{value}</span>
      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{label}</span>
    </div>
  )
}
