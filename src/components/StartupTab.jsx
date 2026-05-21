import { useState, useEffect, useCallback, useMemo } from 'react'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import InfoTooltip from './InfoTooltip.jsx'
import ScanProgress from './ui/ScanProgress.jsx'
import { getProcessInfo, getCategoryMeta } from '../utils/processLookup.js'
import { useAppMode } from '../contexts/AppModeContext.jsx'

const IMPACT_LABEL = { low: 'Faible', medium: 'Moyen', high: 'Élevé' }
const IMPACT_COLOR = { low: 'var(--success)', medium: 'var(--warning)', high: 'var(--danger)' }

const SCAN_STEPS = [
  { label: 'Lecture du registre HKCU...', from: 0 },
  { label: 'Lecture du registre HKLM...', from: 25 },
  { label: 'Analyse du dossier Startup...', from: 50 },
  { label: 'Identification des programmes...', from: 70 },
  { label: "Calcul de l'impact sur le démarrage...", from: 90 },
]

export default function StartupTab({ addToast, onBadgeUpdate }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const [scanReady, setScanReady] = useState(false)
  const [summary, setSummary] = useState('')
  const [disabling, setDisabling] = useState(null)
  const [filter, setFilter] = useState('')

  const scan = useCallback(async () => {
    setLoading(true)
    setScanReady(false)
    setSummary('')
    try {
      const result = await window.api.startupScan()
      const list = Array.isArray(result) ? result : result ? [result] : []
      setItems(list)
      const badge = list.filter(i => {
        const info = getProcessInfo(i.Name, i.Command)
        return info.category === 'unnecessary' || info.category === 'gaming'
      }).length
      onBadgeUpdate?.(badge)
      setSummary(`${list.length} entrées analysées`)
      setScanReady(true)
    } catch (e) {
      addToast('Erreur scan démarrage: ' + e.message, 'error')
      setLoading(false)
    }
  }, [addToast, onBadgeUpdate])

  useEffect(() => { scan() }, [scan])

  const handleDisable = async (item) => {
    const info = getProcessInfo(item.Name, item.Command)
    const ok = await window.api.confirm(
      'Désactiver au démarrage',
      `Désactiver "${item.Name}" du démarrage automatique ?\n\n${info.descriptionFR}\n\nLe programme reste disponible — il ne se lancera plus automatiquement.`
    )
    if (!ok) return
    setDisabling(item.Name)
    try {
      await window.api.startupDisable(item)
      addToast(`"${item.Name}" désactivé du démarrage`, 'success')
      scan()
    } catch (e) {
      addToast('Erreur: ' + e.message, 'error')
    } finally {
      setDisabling(null)
    }
  }

  const registryItems = items.filter(i => i.Type === 'Registry')
  const folderItems = items.filter(i => i.Type === 'Folder')

  const tips = useMemo(() => {
    if (items.length === 0 && !loading) return [{ level: 'good', title: 'Aucun programme au démarrage', body: 'Votre PC démarre sans charger de programmes supplémentaires.' }]
    const t = []
    if (items.length > 15) t.push({ level: 'critical', title: `${items.length} programmes au démarrage — impact majeur`, body: `Chaque programme qui démarre avec Windows consomme RAM et CPU dès l'allumage. Avec ${items.length} entrées, le démarrage peut durer plus de 30 secondes. Désactivez tout ce qui n'est pas indispensable.` })
    else if (items.length > 8) t.push({ level: 'warning', title: `${items.length} programmes au démarrage`, body: `Réduire à 4-6 programmes essentiels peut accélérer le démarrage de 10-20 secondes. Désactiver un programme ne le supprime pas.` })
    else if (items.length > 0) t.push({ level: 'good', title: `${items.length} programmes au démarrage — raisonnable`, body: `Nombre acceptable. Vérifiez qu'aucun programme inconnu ne figure dans la liste.` })
    const unnecessary = items.filter(i => getProcessInfo(i.Name, i.Command).category === 'unnecessary')
    if (unnecessary.length > 0) t.push({ level: 'warning', title: `${unnecessary.length} programme(s) inutile(s) au démarrage`, body: `Ces programmes (${unnecessary.slice(0, 3).map(i => i.Name).join(', ')}${unnecessary.length > 3 ? '…' : ''}) peuvent être désactivés sans risque.` })
    t.push({ level: 'info', title: 'Quoi désactiver en sécurité ?', body: `Gardez : antivirus, pilotes essentiels. Désactivez : Spotify, Discord, launchers de jeux, Adobe, logiciels constructeur (HP/Dell/ASUS). En cas de doute : Google le nom du programme.` })
    return t
  }, [items, loading])

  const filtered = items.filter(i =>
    !filter ||
    (i.Name || '').toLowerCase().includes(filter.toLowerCase()) ||
    (i.Command || '').toLowerCase().includes(filter.toLowerCase())
  )

  const { mode } = useAppMode()

  if (mode === 'simple') {
    const unnecessary = items.filter(i => getProcessInfo(i.Name, i.Command).category === 'unnecessary')
    const estimatedDelay = Math.round(unnecessary.length * 1.5)
    return (
      <TabLayout title="Démarrage" icon="🚀" onRefresh={scan} loading={loading}>
        <div style={{ maxWidth: 560 }}>
          {unnecessary.length > 0 && (
            <div style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid var(--warning)', borderRadius: 12, padding: '14px 18px', marginBottom: 20, fontSize: 14, color: 'var(--warning)', fontWeight: 600 }}>
              {unnecessary.length} logiciel{unnecessary.length > 1 ? 's inutiles ralentissent' : ' inutile ralentit'} ton démarrage d'environ {estimatedDelay} secondes
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {items.map((item, i) => {
              const info = getProcessInfo(item.Name, item.Command)
              const isUnnecessary = info.category === 'unnecessary' || info.category === 'gaming'
              const isSystem = info.category === 'system'
              const icon = isSystem ? '✅' : isUnnecessary ? '🗑️' : '⚠️'
              const labelText = isSystem
                ? 'Nécessaire — ne pas toucher'
                : isUnnecessary
                ? 'Inutile — ralentit ton démarrage'
                : 'Utile si tu l\'utilises souvent'
              const labelColor = isSystem ? 'var(--success)' : isUnnecessary ? 'var(--danger)' : 'var(--warning)'
              return (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: 14, padding: '12px 16px',
                  background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10,
                }}>
                  <span style={{ fontSize: 22 }}>{icon}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 2 }}>{info.name || item.Name}</div>
                    <div style={{ fontSize: 12, color: labelColor, fontWeight: 500 }}>{labelText}</div>
                  </div>
                  {isUnnecessary && (
                    <button
                      onClick={() => handleDisable(item)}
                      disabled={disabling === item.Name}
                      style={{ padding: '7px 14px', background: 'var(--danger)', color: '#fff', borderRadius: 8, fontWeight: 600, fontSize: 13, flexShrink: 0 }}
                    >
                      {disabling === item.Name ? '…' : 'Désactiver'}
                    </button>
                  )}
                </div>
              )
            })}
            {items.length === 0 && !loading && (
              <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-dim)' }}>✅ Aucun programme au démarrage</div>
            )}
          </div>
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Démarrage" icon="🚀" onRefresh={scan} loading={loading}>
      {loading && <ScanProgress steps={SCAN_STEPS} ready={scanReady} onDone={() => setLoading(false)} summary={summary} />}
      {!loading && <TipsPanel tips={tips} />}

      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <StatBadge label="Total" value={items.length} color="var(--text)" />
        <StatBadge label="Registre" value={registryItems.length} color="var(--accent)" tip="Programmes enregistrés dans le registre Windows. C'est la méthode la plus courante pour se lancer au démarrage." />
        <StatBadge label="Dossier Startup" value={folderItems.length} color="var(--warning)" tip="Raccourcis placés dans C:\ProgramData\Microsoft\Windows\Start Menu\Programs\Startup" />
      </div>

      <input
        type="text"
        placeholder="Filtrer par nom ou commande…"
        value={filter}
        onChange={e => setFilter(e.target.value)}
        style={{ width: '100%', padding: '7px 12px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', color: 'var(--text)', fontSize: 13, outline: 'none', marginBottom: 14 }}
      />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {filtered.length === 0 ? (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-dim)' }}>
            {loading ? 'Chargement…' : 'Aucun programme au démarrage'}
          </div>
        ) : filtered.map((item, i) => (
          <StartupItem key={`${item.Name}-${i}`} item={item} onDisable={handleDisable} disabling={disabling === item.Name} />
        ))}
      </div>
    </TabLayout>
  )
}

function StartupItem({ item, onDisable, disabling }) {
  const info = getProcessInfo(item.Name, item.Command)
  const meta = getCategoryMeta(info.category)

  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px' }}>
        {/* Type indicator */}
        <div style={{ width: 8, height: 8, borderRadius: '50%', background: item.Type === 'Registry' ? 'var(--accent)' : 'var(--warning)', flexShrink: 0 }} />

        {/* Main info */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
            <span style={{ fontWeight: 600, fontSize: 13 }}>{item.Name}</span>
            <span style={{ fontSize: 18 }}>{meta.badge}</span>
            <span style={{ fontSize: 11, fontWeight: 600, color: meta.color, background: meta.bg, padding: '1px 6px', borderRadius: 3 }}>
              {meta.label}
            </span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 2 }}>{info.descriptionFR}</div>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--text-dim)', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 300 }} title={item.Command}>
              {item.Type === 'Registry' ? '🔑' : '📁'} {item.Command}
            </span>
            {info.impactLevel && (
              <span style={{ fontSize: 11, color: IMPACT_COLOR[info.impactLevel], flexShrink: 0 }}>
                Impact démarrage : <strong>{IMPACT_LABEL[info.impactLevel]}</strong>
              </span>
            )}
          </div>
        </div>

        {/* Disable button */}
        {info.category !== 'system' ? (
          <button
            onClick={() => onDisable(item)}
            disabled={disabling}
            style={{ padding: '6px 12px', background: disabling ? 'var(--surface2)' : '#7f1d1d', border: '1px solid var(--danger)', color: disabling ? 'var(--text-dim)' : '#fca5a5', borderRadius: 'var(--radius)', fontSize: 12, fontWeight: 500, flexShrink: 0 }}
          >
            {disabling ? 'En cours…' : 'Désactiver'}
          </button>
        ) : (
          <span style={{ fontSize: 11, color: 'var(--text-dim)', padding: '6px 12px', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>Système</span>
        )}
      </div>
    </div>
  )
}

function StatBadge({ label, value, color, tip }) {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '8px 14px', display: 'flex', gap: 8, alignItems: 'center' }}>
      <span style={{ fontSize: 18, fontWeight: 700, color }}>{value}</span>
      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{label}</span>
      {tip && <InfoTooltip text={tip} />}
    </div>
  )
}
