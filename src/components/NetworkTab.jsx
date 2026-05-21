import { useState, useEffect, useCallback } from 'react'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import InfoTooltip from './InfoTooltip.jsx'
import ScanProgress from './ui/ScanProgress.jsx'
import { useAppMode } from '../contexts/AppModeContext.jsx'
import { SimpleStatus, SimpleAction } from './SimpleTabView.jsx'

const SCAN_STEPS = [
  { label: 'Détection de la connexion...', from: 0 },
  { label: 'Analyse des connexions actives...', from: 30 },
  { label: 'Identification des apps réseau...', from: 60 },
  { label: 'Calcul de la bande passante...', from: 85 },
]

export default function NetworkTab({ addToast, onBadgeUpdate }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [scanReady, setScanReady] = useState(false)
  const [summary, setSummary] = useState('')
  const [filter, setFilter] = useState('')

  const scan = useCallback(async () => {
    setLoading(true)
    setScanReady(false)
    setSummary('')
    try {
      const result = await window.api.networkScan()
      setData(result)
      const badge = result.ping > 100 ? 1 : 0
      onBadgeUpdate?.(badge)
      const adapterCount = Array.isArray(result.adapters) ? result.adapters.filter(a => a.Status === 'Up').length : 0
      setSummary(`${adapterCount} interface(s) active(s)`)
      setScanReady(true)
    } catch (e) {
      addToast('Erreur scan réseau: ' + e.message, 'error')
      setLoading(false)
    }
  }, [addToast, onBadgeUpdate])

  useEffect(() => { scan() }, [scan])

  const adapters = data?.adapters || []
  const connections = data?.connections || []
  const ping = data?.ping ?? -1

  const activeAdapters = adapters.filter(a => a.Status === 'Up')
  const filteredConns = connections.filter(c =>
    !filter ||
    (c.ProcessName || '').toLowerCase().includes(filter.toLowerCase()) ||
    (c.RemoteAddress || '').toLowerCase().includes(filter.toLowerCase())
  )

  // Group connections by process
  const byProcess = filteredConns.reduce((acc, c) => {
    const key = c.ProcessName || 'Système'
    if (!acc[key]) acc[key] = []
    acc[key].push(c)
    return acc
  }, {})

  const tips = []
  if (ping === -1) tips.push({ level: 'warning', title: 'Pas de réponse ping vers 8.8.8.8', body: 'Impossible de joindre les serveurs Google DNS. Vérifiez votre connexion internet.' })
  else if (ping > 100) tips.push({ level: 'warning', title: `Latence élevée : ${ping} ms`, body: `Votre ping vers internet est de ${ping} ms. En dessous de 30 ms c'est excellent, 30-80 ms est normal, au-delà de 100 ms la navigation peut être lente.` })
  else tips.push({ level: 'good', title: `Latence normale : ${ping} ms`, body: `Votre connexion internet répond en ${ping} ms (ping vers 8.8.8.8). Excellent en dessous de 30 ms.` })

  if (activeAdapters.length === 0) tips.push({ level: 'critical', title: 'Aucun adaptateur réseau actif', body: 'Aucune interface réseau connectée. Vérifiez votre câble Ethernet ou votre connexion WiFi.' })

  const uniqueProcesses = Object.keys(byProcess).length
  if (uniqueProcesses > 10) tips.push({ level: 'info', title: `${uniqueProcesses} processus ont des connexions actives`, body: 'C\'est normal pour un PC connecté. Vérifiez les processus inconnus qui ont des connexions vers des IP étrangères.' })

  const { mode } = useAppMode()

  if (mode === 'simple') {
    const connected = activeAdapters.length > 0
    const pingOk = ping > 0 && ping <= 100
    return (
      <TabLayout title="Réseau" icon="🌐" onRefresh={scan} loading={loading}>
        <div style={{ maxWidth: 500 }}>
          <SimpleStatus
            icon={connected && pingOk ? '✅' : connected ? '🟠' : '❌'}
            title={!connected ? 'Pas de connexion détectée' : pingOk ? 'Ta connexion internet fonctionne bien' : `Connexion lente (${ping} ms de latence)`}
            description={connected ? `Connecté via ${activeAdapters.map(a => a.Description || a.Name).join(', ')}` : 'Vérifie ton câble Ethernet ou ta connexion Wi-Fi.'}
            color={!connected ? 'var(--danger)' : pingOk ? 'var(--success)' : 'var(--warning)'}
          />
          {ping > 0 && (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 16px', marginBottom: 14, fontSize: 14 }}>
              <span style={{ color: 'var(--text-muted)' }}>Vitesse de réponse : </span>
              <strong style={{ color: pingOk ? 'var(--success)' : 'var(--warning)' }}>
                {ping < 30 ? `${ping} ms — Excellente` : ping < 80 ? `${ping} ms — Normale` : `${ping} ms — Lente`}
              </strong>
            </div>
          )}
          <SimpleAction icon="🔧" label="Paramètres réseau Windows" description="Ouvre les paramètres réseau pour diagnostiquer et dépanner" onClick={() => { window.api.networkOpenSettings(); addToast('Paramètres réseau ouverts', 'info') }} color="var(--accent)" />
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Réseau" icon="🌐" onRefresh={scan} loading={loading}>
      {loading && <ScanProgress steps={SCAN_STEPS} ready={scanReady} onDone={() => setLoading(false)} summary={summary} />}
      {!loading && <TipsPanel tips={tips} />}

      {/* Adapters */}
      <Section title="Interfaces réseau" tooltip="Les adaptateurs réseau sont les interfaces physiques ou virtuelles par lesquelles votre PC communique : WiFi, Ethernet, VPN, etc.">
        {adapters.length === 0 ? (
          <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>Aucun adaptateur trouvé</div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 10 }}>
            {adapters.map((a, i) => (
              <div key={i} style={{ background: 'var(--surface)', border: `1px solid ${a.Status === 'Up' ? 'var(--success)' : 'var(--border)'}`, borderRadius: 'var(--radius)', padding: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, alignItems: 'flex-start' }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13 }}>{a.Alias}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>{a.Description}</div>
                  </div>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 6px', borderRadius: 4, background: a.Status === 'Up' ? 'rgba(63,174,106,0.1)' : 'var(--surface2)', color: a.Status === 'Up' ? 'var(--success)' : 'var(--text-dim)' }}>
                    {a.Status === 'Up' ? '● Connecté' : '○ Hors ligne'}
                  </span>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {a.IPv4 && <InfoRow label="IPv4" value={a.IPv4} />}
                  {a.DNS && <InfoRow label="DNS" value={a.DNS} />}
                  {a.Speed && <InfoRow label="Vitesse" value={a.Speed} />}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* Ping */}
      <Section title="Latence internet" tooltip="Temps en millisecondes pour joindre les serveurs DNS Google (8.8.8.8). Mesure la qualité de votre connexion.">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 16px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
          <div style={{ fontSize: 36, fontWeight: 700, color: ping === -1 ? 'var(--danger)' : ping < 30 ? 'var(--success)' : ping < 100 ? 'var(--warning)' : 'var(--danger)' }}>
            {ping === -1 ? '—' : `${ping}`}
          </div>
          <div>
            <div style={{ fontWeight: 600, fontSize: 14 }}>{ping === -1 ? 'Pas de réponse' : `${ping} ms vers 8.8.8.8`}</div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {ping === -1 ? 'Vérifiez votre connexion' : ping < 30 ? 'Excellent' : ping < 80 ? 'Bon' : ping < 150 ? 'Acceptable' : 'Lent — problème de connexion'}
            </div>
          </div>
        </div>
      </Section>

      {/* Connections */}
      <Section title={`Connexions actives (${connections.length})`} tooltip="Toutes les connexions TCP établies. Chaque programme qui communique sur internet apparaît ici. Normal d'en voir plusieurs dizaines.">
        <input type="text" placeholder="Filtrer par processus ou IP…" value={filter} onChange={e => setFilter(e.target.value)}
          style={{ width: '100%', padding: '7px 12px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', color: 'var(--text)', fontSize: 13, outline: 'none', marginBottom: 12 }} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {Object.entries(byProcess).slice(0, 20).map(([proc, conns]) => (
            <div key={proc} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', overflow: 'hidden' }}>
              <div style={{ padding: '8px 12px', background: 'var(--surface2)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 600, fontSize: 13 }}>{proc}</span>
                <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{conns.length} connexion(s)</span>
              </div>
              <div style={{ padding: '6px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
                {conns.slice(0, 5).map((c, i) => (
                  <div key={i} style={{ display: 'flex', gap: 8, fontSize: 11, color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                    <span>{c.LocalAddress}:{c.LocalPort}</span>
                    <span style={{ color: 'var(--text-dim)' }}>→</span>
                    <span style={{ color: 'var(--accent)' }}>{c.RemoteAddress}:{c.RemotePort}</span>
                  </div>
                ))}
                {conns.length > 5 && <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>+{conns.length - 5} autres</div>}
              </div>
            </div>
          ))}
          {Object.keys(byProcess).length > 20 && <div style={{ textAlign: 'center', color: 'var(--text-dim)', fontSize: 12 }}>Affichage limité à 20 processus — filtrez pour voir plus</div>}
        </div>
      </Section>
    </TabLayout>
  )
}

function Section({ title, tooltip, children }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <h3 style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>{title}</h3>
        {tooltip && <InfoTooltip text={tooltip} />}
      </div>
      {children}
    </div>
  )
}

function InfoRow({ label, value }) {
  return (
    <div style={{ display: 'flex', gap: 8, fontSize: 12 }}>
      <span style={{ color: 'var(--text-dim)', minWidth: 40 }}>{label}</span>
      <span style={{ color: 'var(--text-muted)', fontFamily: 'monospace' }}>{value}</span>
    </div>
  )
}
