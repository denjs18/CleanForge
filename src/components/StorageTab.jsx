import { useState, useEffect, useCallback, useMemo } from 'react'
import { formatBytes } from '../utils/format.js'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import ScanProgress from './ui/ScanProgress.jsx'
import { useAppMode } from '../contexts/AppModeContext.jsx'

const SCAN_STEPS = [
  { label: 'Lecture des partitions disque...', from: 0 },
  { label: 'Analyse des fichiers temporaires Windows...', from: 10 },
  { label: 'Analyse du cache navigateurs...', from: 25 },
  { label: 'Scan des fichiers prefetch...', from: 40 },
  { label: 'Analyse de la corbeille...', from: 55 },
  { label: 'Calcul des plus gros dossiers...', from: 70 },
  { label: "Calcul de l'espace récupérable...", from: 85 },
]

export default function StorageTab({ addToast, onBadgeUpdate }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [scanReady, setScanReady] = useState(false)
  const [summary, setSummary] = useState('')
  const [cleaning, setCleaning] = useState(false)
  const [selected, setSelected] = useState([])

  const scan = useCallback(async () => {
    setLoading(true)
    setScanReady(false)
    setSummary('')
    try {
      const result = await window.api.storagesScan()
      setData(result)
      setSelected(result.tempFolders.map(f => f.path))
      const drives = result.drives || []
      const badge = drives.filter(d => { const t = (d.Used||0)+(d.Free||0); return t > 0 && (d.Used/t) > 0.85 }).length
      onBadgeUpdate?.(badge)
      setSummary(`${drives.length} partition(s) analysée(s)`)
      setScanReady(true)
    } catch (e) {
      addToast('Erreur lors du scan stockage: ' + e.message, 'error')
      setLoading(false)
    }
  }, [addToast])

  useEffect(() => { scan() }, [scan])

  const totalTempSize = data?.tempFolders?.reduce((s, f) => s + f.size, 0) || 0
  const recycleBinSize = data?.recycleBinSize || 0
  const totalCleanable = totalTempSize + recycleBinSize

  const tips = useMemo(() => {
    if (!data) return []
    const t = []
    const drives = data.drives || []

    // Analyse disques
    drives.forEach(d => {
      const total = (d.Used || 0) + (d.Free || 0)
      const pct = total > 0 ? Math.round((d.Used / total) * 100) : 0
      if (pct >= 95) t.push({
        level: 'critical',
        title: `Disque ${d.Name}: presque plein (${pct}%)`,
        body: `Votre disque ${d.Name}: est rempli à ${pct}%. Windows a besoin d'espace libre pour fonctionner correctement (swap, fichiers temp, mises à jour). En dessous de 5% d'espace libre, le PC peut planter ou devenir très lent.`,
      })
      else if (pct >= 80) t.push({
        level: 'warning',
        title: `Disque ${d.Name}: espace limité (${pct}%)`,
        body: `Il reste seulement ${formatBytes(d.Free)} sur le disque ${d.Name}:. Pensez à supprimer les fichiers inutiles ou déplacer des données vers un disque externe.`,
      })
    })

    // Fichiers temporaires
    if (totalTempSize > 2 * 1024 * 1024 * 1024) t.push({
      level: 'warning',
      title: `${formatBytes(totalTempSize)} de fichiers temporaires accumulés`,
      body: `Les fichiers temporaires sont créés par Windows et les applications pour fonctionner, mais ils ne se suppriment pas automatiquement. Après un nettoyage, ils se recréeront progressivement — c'est normal. Ce nettoyage est 100% sûr.`,
    })
    else if (totalTempSize > 500 * 1024 * 1024) t.push({
      level: 'info',
      title: `${formatBytes(totalTempSize)} de fichiers temporaires`,
      body: `Ces fichiers sont laissés par Windows, les navigateurs et les installateurs. Ils peuvent être supprimés sans risque — vos applications et données personnelles ne seront pas affectées.`,
    })

    // Corbeille
    if (recycleBinSize > 1024 * 1024 * 1024) t.push({
      level: 'warning',
      title: `Corbeille : ${formatBytes(recycleBinSize)} non vidée`,
      body: `La corbeille conserve les fichiers supprimés au cas où vous changez d'avis. Plus d'1 Go y est stocké — si vous êtes sûr de ne pas en avoir besoin, videz-la pour récupérer cet espace.`,
    })

    // Tout va bien
    if (t.length === 0) t.push({
      level: 'good',
      title: 'Stockage en bonne santé',
      body: `Vos disques ont suffisamment d'espace libre et peu de fichiers temporaires. Refaites ce scan régulièrement (1 fois par mois) pour maintenir votre PC en forme.`,
    })

    return t
  }, [data, totalTempSize, recycleBinSize])

  const togglePath = (path) => {
    setSelected(prev => prev.includes(path) ? prev.filter(p => p !== path) : [...prev, path])
  }

  const handleCleanTemps = async () => {
    if (selected.length === 0) return
    const ok = await window.api.confirm('Nettoyage fichiers temporaires', `Supprimer les fichiers temporaires dans ${selected.length} dossier(s) ?`)
    if (!ok) return
    setCleaning(true)
    try {
      const result = await window.api.storageCleanTemps(selected)
      addToast(`Nettoyé : ${formatBytes(result.totalCleaned)} libérés`, 'success')
      scan()
    } catch (e) {
      addToast('Erreur nettoyage: ' + e.message, 'error')
    } finally {
      setCleaning(false)
    }
  }

  const handleEmptyRecycleBin = async () => {
    const ok = await window.api.confirm('Vider la Corbeille', 'Supprimer définitivement tout le contenu de la Corbeille ?')
    if (!ok) return
    try {
      await window.api.storageEmptyRecycleBin()
      addToast('Corbeille vidée', 'success')
      scan()
    } catch (e) {
      addToast('Erreur: ' + e.message, 'error')
    }
  }

  const handleCleanWindowsUpdate = async () => {
    const ok = await window.api.confirm('Cache Windows Update', 'Supprimer les fichiers de mise à jour téléchargés ? Le service sera redémarré.')
    if (!ok) return
    setCleaning(true)
    try {
      const result = await window.api.storageCleanWindowsUpdate()
      addToast(`Cache WU nettoyé: ${formatBytes(result.totalCleaned)} libérés`, 'success')
      scan()
    } catch (e) {
      addToast('Erreur: ' + e.message, 'error')
    } finally {
      setCleaning(false)
    }
  }

  const { mode } = useAppMode()

  if (mode === 'simple') {
    const drives = data?.drives || []
    const main = [...drives].sort((a, b) => (b.Used + b.Free) - (a.Used + a.Free))[0]
    const pct = main ? Math.round((main.Used / (main.Used + main.Free)) * 100) : 0
    const barColor = pct >= 90 ? 'var(--danger)' : pct >= 75 ? 'var(--warning)' : 'var(--success)'
    return (
      <TabLayout title="Stockage" icon="💾" onRefresh={scan} loading={loading}>
        <div style={{ maxWidth: 500 }}>
          {main && (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24, marginBottom: 20 }}>
              <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 16 }}>Espace sur ton disque</div>
              <div style={{ height: 16, background: 'var(--surface2)', borderRadius: 8, overflow: 'hidden', marginBottom: 10 }}>
                <div style={{ height: '100%', width: `${pct}%`, background: barColor, borderRadius: 8, transition: 'width 0.4s' }} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, color: 'var(--text-muted)', marginBottom: 12 }}>
                <span>Utilisé : {formatBytes(main.Used)}</span>
                <span>Libre : {formatBytes(main.Free)}</span>
              </div>
              {pct >= 80 && (
                <div style={{ fontSize: 13, color: 'var(--warning)', fontWeight: 500 }}>
                  ⚠ Ton disque est presque plein. Il est conseillé de garder au moins 15% d'espace libre.
                </div>
              )}
            </div>
          )}
          <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 24, marginBottom: 20 }}>
            <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>
              Tu peux libérer environ {formatBytes(totalCleanable)} en nettoyant les fichiers inutiles
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>
              Des fichiers temporaires et la corbeille prennent de la place sans servir à rien.
            </div>
            <button
              onClick={async () => {
                const ok = await window.api.confirm('Nettoyer maintenant', 'Supprimer les fichiers temporaires et vider la corbeille ?')
                if (!ok) return
                setCleaning(true)
                try {
                  const r = await window.api.storageCleanTemps(data?.tempFolders?.map(f => f.path) || [])
                  if (recycleBinSize > 0) await window.api.storageEmptyRecycleBin()
                  addToast(`${formatBytes(r.totalCleaned || 0)} libérés !`, 'success')
                  scan()
                } catch (e) { addToast(e.message, 'error') }
                finally { setCleaning(false) }
              }}
              disabled={cleaning || totalCleanable === 0}
              style={{ padding: '12px 24px', background: totalCleanable === 0 ? 'var(--surface2)' : 'var(--accent)', color: '#fff', borderRadius: 50, fontWeight: 700, fontSize: 15 }}
            >
              {cleaning ? '⏳ Nettoyage…' : '🧹 Nettoyer maintenant'}
            </button>
          </div>
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Stockage" icon="💾" onRefresh={scan} loading={loading}>
      {loading && <ScanProgress steps={SCAN_STEPS} ready={scanReady} onDone={() => setLoading(false)} summary={summary} />}
      {!loading && <TipsPanel tips={tips} />}
      {/* Disques */}
      {data?.drives?.length > 0 && (
        <Section title="Disques">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12 }}>
            {data.drives.map(d => {
              const total = (d.Used || 0) + (d.Free || 0)
              const pct = total > 0 ? Math.round((d.Used / total) * 100) : 0
              const color = pct > 90 ? 'var(--danger)' : pct > 70 ? 'var(--warning)' : 'var(--accent)'
              return (
                <div key={d.Name} style={{ background: 'var(--surface)', borderRadius: 'var(--radius)', padding: 14, border: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{ fontWeight: 700, fontSize: 18 }}>{d.Name}:</span>
                    <span style={{ color: 'var(--text-muted)', fontSize: 12 }}>{pct}%</span>
                  </div>
                  <div style={{ height: 6, background: 'var(--surface2)', borderRadius: 3, overflow: 'hidden', marginBottom: 8 }}>
                    <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 3, transition: 'width 0.4s' }} />
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {formatBytes(d.Used)} utilisé · {formatBytes(d.Free)} libre
                  </div>
                </div>
              )
            })}
          </div>
        </Section>
      )}

      {/* Résumé */}
      <Section title="Espace récupérable">
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          <Stat label="Fichiers temp" value={formatBytes(totalTempSize)} color="var(--warning)" />
          <Stat label="Corbeille" value={formatBytes(recycleBinSize)} color="var(--accent)" />
          <Stat label="Total" value={formatBytes(totalCleanable)} color="var(--success)" />
        </div>
      </Section>

      {/* Fichiers temporaires */}
      <Section title="Fichiers temporaires">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
          {data?.tempFolders?.map(f => (
            <label key={f.path} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', background: 'var(--surface2)', borderRadius: 'var(--radius)', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={selected.includes(f.path)}
                onChange={() => togglePath(f.path)}
                style={{ accentColor: 'var(--accent)', width: 14, height: 14 }}
              />
              <span style={{ flex: 1, fontSize: 12, color: 'var(--text-muted)', fontFamily: 'monospace' }}>{f.path}</span>
              <span style={{ fontSize: 12, fontWeight: 600, color: f.size > 0 ? 'var(--warning)' : 'var(--text-dim)' }}>
                {formatBytes(f.size)}
              </span>
            </label>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <ActionBtn
            onClick={handleCleanTemps}
            disabled={cleaning || selected.length === 0}
            label={`Nettoyer sélection (${formatBytes(
              data?.tempFolders?.filter(f => selected.includes(f.path)).reduce((s, f) => s + f.size, 0) || 0
            )})`}
            color="var(--warning)"
          />
          <ActionBtn
            onClick={handleEmptyRecycleBin}
            disabled={cleaning || recycleBinSize === 0}
            label={`Vider Corbeille (${formatBytes(recycleBinSize)})`}
            color="var(--accent)"
          />
          <ActionBtn
            onClick={handleCleanWindowsUpdate}
            disabled={cleaning}
            label="Cache Windows Update"
            color="var(--text-dim)"
          />
        </div>
      </Section>
    </TabLayout>
  )
}

function Section({ title, children }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <h3 style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
        {title}
      </h3>
      {children}
    </div>
  )
}

function Stat({ label, value, color }) {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 18px', minWidth: 120 }}>
      <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 4 }}>{label}</div>
      <div style={{ fontSize: 20, fontWeight: 700, color }}>{value}</div>
    </div>
  )
}

function ActionBtn({ onClick, disabled, label, color = 'var(--accent)' }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        padding: '8px 14px',
        background: disabled ? 'var(--surface2)' : color,
        color: '#fff',
        borderRadius: 'var(--radius)',
        fontWeight: 600,
        fontSize: 13,
        transition: 'opacity 0.15s',
      }}
    >
      {label}
    </button>
  )
}
