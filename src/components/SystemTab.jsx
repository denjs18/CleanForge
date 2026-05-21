import { useState, useEffect, useCallback, useMemo } from 'react'
import { formatBytes, formatDate } from '../utils/format.js'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import { useAppMode } from '../contexts/AppModeContext.jsx'
import { SimpleStatus, SimpleAction } from './SimpleTabView.jsx'

export default function SystemTab({ addToast, onBadgeUpdate }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [log, setLog] = useState('')
  const [showLog, setShowLog] = useState(false)

  const scan = useCallback(async () => {
    setLoading(true)
    try {
      const result = await window.api.systemScan()
      setData(result)
      const upd = parseInt(result.pendingUpdates) || 0
      const unhealthy = (Array.isArray(result.diskHealth) ? result.diskHealth : []).filter(d => d.HealthStatus !== 'Healthy').length
      onBadgeUpdate?.((upd > 0 ? 1 : 0) + unhealthy)
    } catch (e) {
      addToast('Erreur scan système: ' + e.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [addToast, onBadgeUpdate])

  useEffect(() => { scan() }, [scan])

  const handleSfc = async () => {
    const ok = await window.api.confirm('Lancer SFC /scannow', 'Analyser et réparer les fichiers système Windows ? Une fenêtre admin va s\'ouvrir.')
    if (!ok) return
    const r = await window.api.systemRunSfc()
    if (r.launched) addToast('SFC lancé dans une fenêtre admin', 'info')
    else addToast('Erreur lancement SFC: ' + r.error, 'error')
  }

  const handleOpenUpdates = async () => {
    await window.api.systemOpenUpdates()
    addToast('Windows Update ouvert', 'info')
  }

  const handleShowLog = async () => {
    const content = await window.api.systemGetLog()
    setLog(content || '(Aucune action enregistrée)')
    setShowLog(true)
  }

  const os = data?.os || {}
  const diskHealth = Array.isArray(data?.diskHealth) ? data.diskHealth : data?.diskHealth ? [data.diskHealth] : []
  const errors = Array.isArray(data?.recentErrors) ? data.recentErrors : data?.recentErrors ? [data.recentErrors] : []
  const upd = data?.pendingUpdates

  const tips = useMemo(() => {
    if (!data) return []
    const t = []
    const updCount = parseInt(upd)
    const unhealthyDisks = diskHealth.filter(d => d.HealthStatus !== 'Healthy')

    // Mises à jour
    if (!isNaN(updCount) && updCount >= 10) t.push({
      level: 'critical',
      title: `${updCount} mises à jour en attente — risque de sécurité`,
      body: `Votre système accumule beaucoup de mises à jour non installées. Ces mises à jour contiennent souvent des correctifs de sécurité critiques qui protègent contre les virus et les ransomwares. Installez-les dès que possible, de préférence le soir pour éviter les interruptions.`,
      action: { label: 'Ouvrir Windows Update', fn: handleOpenUpdates },
    })
    else if (!isNaN(updCount) && updCount > 0) t.push({
      level: 'warning',
      title: `${updCount} mise(s) à jour disponible(s)`,
      body: `Gardez Windows à jour pour bénéficier des derniers correctifs de sécurité et améliorations de stabilité. Les mises à jour prennent généralement 10 à 30 minutes et nécessitent un redémarrage.`,
      action: { label: 'Ouvrir Windows Update', fn: handleOpenUpdates },
    })
    else if (!isNaN(updCount) && updCount === 0) t.push({
      level: 'good',
      title: 'Windows est à jour',
      body: 'Toutes les mises à jour de sécurité et de fonctionnalités sont installées. Votre système est protégé.',
    })

    // Santé disques
    unhealthyDisks.forEach(d => t.push({
      level: 'critical',
      title: `Disque "${d.FriendlyName}" : état anormal (${d.HealthStatus})`,
      body: `Un disque en mauvaise santé peut perdre des données sans prévenir. Sauvegardez immédiatement vos fichiers importants sur un autre support (clé USB, disque externe, cloud). Envisagez de remplacer ce disque rapidement.`,
    }))

    // Erreurs système
    if (errors.length >= 15) t.push({
      level: 'warning',
      title: `${errors.length} erreurs système récentes`,
      body: `Un nombre élevé d'erreurs dans le journal Windows peut indiquer un pilote défaillant, un disque qui commence à lâcher, ou un problème matériel. Regardez les sources qui reviennent souvent dans la liste des erreurs ci-dessous.`,
    })

    // SFC explication
    t.push({
      level: 'info',
      title: 'Que fait SFC /scannow ?',
      body: `SFC (System File Checker) est un outil Windows qui vérifie l'intégrité des fichiers système et répare ceux qui sont corrompus ou manquants. À utiliser si Windows se comporte bizarrement, si des applications plantent, ou après une mise à jour ratée. L'opération prend 5 à 15 minutes et nécessite les droits administrateur.`,
    })

    return t
  }, [data, upd, diskHealth, errors, handleOpenUpdates])

  const { mode } = useAppMode()

  if (mode === 'simple') {
    const updCount = parseInt(upd) || 0
    return (
      <TabLayout title="Système" icon="🖥️" onRefresh={scan} loading={loading}>
        <div style={{ maxWidth: 500 }}>
          <SimpleStatus
            icon={updCount === 0 ? '✅' : updCount >= 10 ? '🔴' : '🟠'}
            title={updCount === 0 ? 'Windows est à jour' : `${updCount} mise(s) à jour disponible(s)`}
            description={updCount === 0 ? 'Ton ordinateur est à jour et protégé.' : 'Des mises à jour améliorent la sécurité et la stabilité de ton PC.'}
            color={updCount === 0 ? 'var(--success)' : updCount >= 10 ? 'var(--danger)' : 'var(--warning)'}
          />
          {os.Caption && (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '14px 16px', marginBottom: 16, fontSize: 14, color: 'var(--text-muted)' }}>
              🖥️ <strong style={{ color: 'var(--text)' }}>{os.Caption}</strong>
              {os.TotalRAM && <span style={{ marginLeft: 12 }}>· {formatBytes(os.TotalRAM)} de mémoire</span>}
            </div>
          )}
          <SimpleAction icon="🔄" label="Mettre à jour Windows" description="Installe les dernières améliorations et correctifs de sécurité" onClick={handleOpenUpdates} color="var(--accent)" />
          <SimpleAction icon="🔍" label="Réparer Windows" description="Vérifie et répare les fichiers système corrompus (~15 min)" onClick={handleSfc} color="var(--warning)" />
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Système" icon="🖥️" onRefresh={scan} loading={loading}>
      <TipsPanel tips={tips} />
      {/* OS Info */}
      <Section title="Informations système">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
          <InfoCard label="Système" value={os.Caption || '…'} />
          <InfoCard label="Version" value={os.Version ? `${os.Version} (Build ${os.BuildNumber})` : '…'} />
          <InfoCard label="Architecture" value={os.Architecture || '…'} />
          <InfoCard label="Modèle" value={os.Model ? `${os.Manufacturer} ${os.Model}` : '…'} />
          <InfoCard label="RAM totale" value={os.TotalRAM ? formatBytes(os.TotalRAM) : '…'} />
          <InfoCard label="Dernier démarrage" value={os.LastBoot ? formatDate(os.LastBoot) : '…'} />
        </div>
      </Section>

      {/* Mises à jour */}
      <Section title="Mises à jour Windows">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 16px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', marginBottom: 10 }}>
          <div>
            <span style={{ fontSize: 28 }}>{upd === 'N/A' ? '⚙️' : parseInt(upd) > 0 ? '🟡' : '✅'}</span>
          </div>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 2 }}>
              {upd === undefined ? 'Chargement…' : upd === 'N/A' ? 'Vérification non disponible' : `${upd} mise(s) à jour disponible(s)`}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {parseInt(upd) > 0 ? 'Votre système n\'est pas à jour' : 'Système à jour'}
            </div>
          </div>
          <button
            onClick={handleOpenUpdates}
            style={{ marginLeft: 'auto', padding: '7px 14px', background: 'var(--accent)', color: '#fff', borderRadius: 'var(--radius)', fontWeight: 600, fontSize: 13 }}
          >
            Ouvrir Windows Update
          </button>
        </div>
      </Section>

      {/* Santé disques */}
      {diskHealth.length > 0 && (
        <Section title="Santé des disques">
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {diskHealth.map((d, i) => (
              <div key={i} style={{
                background: 'var(--surface)',
                border: `1px solid ${d.HealthStatus === 'Healthy' ? 'var(--success)' : 'var(--danger)'}`,
                borderRadius: 'var(--radius)',
                padding: '12px 16px',
                minWidth: 180,
              }}>
                <div style={{ fontWeight: 600, marginBottom: 4 }}>{d.FriendlyName || `Disque ${i + 1}`}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 4 }}>{d.MediaType}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>{formatBytes(d.Size)}</div>
                <span style={{
                  padding: '2px 8px',
                  borderRadius: 4,
                  fontSize: 11,
                  fontWeight: 700,
                  background: d.HealthStatus === 'Healthy' ? '#14532d' : '#7f1d1d',
                  color: d.HealthStatus === 'Healthy' ? '#86efac' : '#fca5a5',
                }}>
                  {d.HealthStatus === 'Healthy' ? '✓ Sain' : `⚠ ${d.HealthStatus}`}
                </span>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Outils */}
      <Section title="Outils système">
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <ActionButton onClick={handleSfc} icon="🔍" label="SFC /scannow" desc="Réparer les fichiers système" color="var(--accent)" />
          <ActionButton onClick={handleOpenUpdates} icon="🔄" label="Windows Update" desc="Gérer les mises à jour" color="var(--success)" />
          <ActionButton onClick={handleShowLog} icon="📋" label="Journal d'actions" desc="Voir les actions effectuées" color="var(--text-dim)" />
        </div>
      </Section>

      {/* Erreurs récentes */}
      {errors.length > 0 && (
        <Section title={`Erreurs système récentes (${errors.length})`}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {errors.slice(0, 10).map((e, i) => (
              <div key={i} style={{
                padding: '8px 12px',
                background: 'var(--surface)',
                border: '1px solid #7f1d1d',
                borderRadius: 'var(--radius)',
                fontSize: 12,
              }}>
                <div style={{ display: 'flex', gap: 10, marginBottom: 2 }}>
                  <span style={{ color: 'var(--danger)', fontWeight: 600 }}>{e.Source}</span>
                  <span style={{ color: 'var(--text-dim)' }}>{formatDate(e.TimeGenerated)}</span>
                </div>
                <div style={{ color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={e.Message}>
                  {e.Message}
                </div>
              </div>
            ))}
          </div>
        </Section>
      )}

      {/* Log modal */}
      {showLog && (
        <div
          onClick={() => setShowLog(false)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
          }}
        >
          <div
            onClick={e => e.stopPropagation()}
            style={{
              background: 'var(--surface)', border: '1px solid var(--border)',
              borderRadius: 'var(--radius-lg)', padding: 20, width: 640, maxHeight: '70vh',
              display: 'flex', flexDirection: 'column', gap: 12,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontWeight: 700 }}>Journal d'actions Win Cleaner</h3>
              <button onClick={() => setShowLog(false)} style={{ background: 'none', color: 'var(--text-muted)', fontSize: 18, padding: 4 }}>✕</button>
            </div>
            <pre style={{
              flex: 1, overflow: 'auto', fontFamily: 'monospace', fontSize: 11,
              color: 'var(--text-muted)', background: 'var(--bg)', padding: 12,
              borderRadius: 'var(--radius)', border: '1px solid var(--border)',
              whiteSpace: 'pre-wrap', wordBreak: 'break-all',
            }}>
              {log}
            </pre>
          </div>
        </div>
      )}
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

function InfoCard({ label, value }) {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '10px 14px' }}>
      <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 3 }}>{label}</div>
      <div style={{ fontWeight: 600, fontSize: 13 }}>{value}</div>
    </div>
  )
}

function ActionButton({ onClick, icon, label, desc, color }) {
  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 4,
        padding: '12px 16px',
        background: 'var(--surface)',
        border: `1px solid ${color}`,
        borderRadius: 'var(--radius)',
        minWidth: 160,
        textAlign: 'left',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 18 }}>{icon}</span>
        <span style={{ fontWeight: 600, fontSize: 13, color }}>{label}</span>
      </div>
      <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{desc}</span>
    </button>
  )
}
