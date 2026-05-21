import { useState, useEffect, useCallback, useMemo } from 'react'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import InfoTooltip from './InfoTooltip.jsx'
import ScanProgress from './ui/ScanProgress.jsx'
import { useAppMode } from '../contexts/AppModeContext.jsx'
import { SimpleStatus, SimpleAction } from './SimpleTabView.jsx'

const SCAN_STEPS = [
  { label: 'Vérification de Windows Defender...', from: 0 },
  { label: 'Vérification du pare-feu...', from: 25 },
  { label: 'Recherche de mises à jour Windows...', from: 50 },
  { label: 'Analyse des risques détectés...', from: 75 },
]

function daysSince(dateStr) {
  if (!dateStr) return null
  try {
    const d = new Date(dateStr.replace(/\/Date\((\d+)[+-].*\)\//, (_, ms) => new Date(+ms).toISOString()))
    if (isNaN(d)) return null
    return Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24))
  } catch { return null }
}

function formatDefenderDate(dateStr) {
  if (!dateStr) return 'Inconnue'
  const days = daysSince(dateStr)
  if (days === null) return 'Inconnue'
  if (days === 0) return "Aujourd'hui"
  if (days === 1) return 'Hier'
  return `Il y a ${days} jour(s)`
}

export default function SecurityTab({ addToast, onBadgeUpdate }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [scanReady, setScanReady] = useState(false)
  const [summary, setSummary] = useState('')

  const scan = useCallback(async () => {
    setLoading(true)
    setScanReady(false)
    setSummary('')
    try {
      const result = await window.api.securityScan()
      setData(result)
      let issues = 0
      if (!result.defender?.RealTimeProtectionEnabled) issues++
      if (result.pendingUpdates > 0) issues++
      const fw = Array.isArray(result.firewall) ? result.firewall : []
      if (fw.some(f => !f.Enabled)) issues++
      onBadgeUpdate?.(issues)
      setSummary(issues === 0 ? 'Aucun problème détecté' : `${issues} point(s) à vérifier`)
      setScanReady(true)
    } catch (e) {
      addToast('Erreur scan sécurité: ' + e.message, 'error')
      setLoading(false)
    }
  }, [addToast, onBadgeUpdate])

  useEffect(() => { scan() }, [scan])

  const defender = data?.defender || {}
  const firewall = Array.isArray(data?.firewall) ? data.firewall : data?.firewall ? [data.firewall] : []
  const uac = data?.uacEnabled
  const updates = data?.pendingUpdates || 0

  const signatureAge = daysSince(defender.AntivirusSignatureLastUpdated)
  const scanAge = daysSince(defender.LastQuickScanTime)

  const tips = useMemo(() => {
    if (!data) return []
    const t = []

    if (!defender.AntivirusEnabled) t.push({ level: 'critical', title: 'Windows Defender désactivé', body: 'Votre antivirus est inactif. Votre PC est exposé aux virus, ransomwares et logiciels malveillants. Activez-le immédiatement dans Sécurité Windows.', action: { label: 'Ouvrir Sécurité Windows', fn: () => window.api.systemOpenUpdates?.() } })
    else if (!defender.RealTimeProtectionEnabled) t.push({ level: 'critical', title: 'Protection en temps réel désactivée', body: 'Windows Defender est installé mais la protection en temps réel est désactivée. Votre PC n\'est pas protégé contre les nouvelles menaces.' })
    else t.push({ level: 'good', title: 'Windows Defender actif', body: `Antivirus actif avec protection en temps réel. Signatures mises à jour ${formatDefenderDate(defender.AntivirusSignatureLastUpdated)}.` })

    if (signatureAge !== null && signatureAge > 7) t.push({ level: 'warning', title: `Définitions antivirus vieilles de ${signatureAge} jours`, body: 'Des définitions récentes sont essentielles pour détecter les nouveaux virus. Vérifiez votre connexion internet ou forcez une mise à jour dans Windows Defender.' })

    if (scanAge !== null && scanAge > 30) t.push({ level: 'warning', title: `Dernier scan antivirus : il y a ${scanAge} jours`, body: 'Un scan rapide hebdomadaire est recommandé pour détecter les menaces éventuelles.' })

    const disabledFw = firewall.filter(f => !f.Enabled)
    if (disabledFw.length > 0) t.push({ level: 'critical', title: `Pare-feu désactivé (${disabledFw.map(f => f.Name).join(', ')})`, body: 'Le pare-feu Windows bloque les connexions non autorisées. Le désactiver expose votre PC aux attaques réseau.' })
    else if (firewall.length > 0) t.push({ level: 'good', title: 'Pare-feu Windows actif', body: `Profils actifs : ${firewall.filter(f => f.Enabled).map(f => f.Name).join(', ')}.` })

    if (uac === false) t.push({ level: 'warning', title: "Contrôle de compte d'utilisateur (UAC) désactivé", body: "L'UAC demande confirmation avant toute modification système. Le désactiver facilite les infections silencieuses par les malwares." })

    if (updates >= 10) t.push({ level: 'critical', title: `${updates} mises à jour en attente`, body: 'Des mises à jour critiques de sécurité ne sont pas installées. Installez-les dès que possible.', action: { label: 'Ouvrir Windows Update', fn: () => window.api.systemOpenUpdates() } })
    else if (updates > 0) t.push({ level: 'warning', title: `${updates} mise(s) à jour disponible(s)`, body: 'Gardez Windows à jour pour bénéficier des derniers correctifs de sécurité.' })
    else t.push({ level: 'good', title: 'Windows est à jour', body: 'Toutes les mises à jour de sécurité sont installées.' })

    return t
  }, [data, defender, firewall, uac, updates, signatureAge, scanAge])

  const { mode } = useAppMode()

  if (mode === 'simple') {
    const avOk = defender.AntivirusEnabled && defender.RealTimeProtectionEnabled
    const fwOk = firewall.length === 0 || firewall.every(f => f.Enabled)
    const allOk = avOk && fwOk && updates === 0 && uac !== false
    return (
      <TabLayout title="Sécurité" icon="🛡️" onRefresh={scan} loading={loading}>
        <div style={{ maxWidth: 500 }}>
          <SimpleStatus
            icon={allOk ? '🛡️' : '⚠️'}
            title={allOk ? 'Ton PC est protégé' : 'Des points de sécurité méritent ton attention'}
            description={allOk ? 'Antivirus actif, pare-feu actif, système à jour.' : 'Vérifie les éléments ci-dessous pour sécuriser ton PC.'}
            color={allOk ? 'var(--success)' : 'var(--warning)'}
          />
          {!avOk && <SimpleStatus icon="🦠" title="Antivirus inactif" description="Ton PC n'est pas protégé contre les virus. Active Windows Defender dans les paramètres de sécurité." color="var(--danger)" />}
          {!fwOk && <SimpleStatus icon="🔥" title="Pare-feu désactivé" description="Le pare-feu protège ton PC contre les connexions non autorisées depuis internet." color="var(--danger)" />}
          {updates > 0 && <SimpleStatus icon="🔄" title={`${updates} mise(s) à jour disponible(s)`} description="Des correctifs de sécurité sont prêts à être installés. Maintiens Windows à jour pour rester protégé." color={updates >= 5 ? 'var(--danger)' : 'var(--warning)'} />}
          {uac === false && <SimpleStatus icon="🔓" title="Protection désactivée" description="Une protection importante contre les modifications non autorisées est désactivée." color="var(--warning)" />}
          <SimpleAction icon="🔒" label="Ouvrir les paramètres de sécurité" description="Vérifie et active toutes les protections Windows" onClick={() => { window.api.securityOpenDefender(); addToast('Sécurité Windows ouvert', 'info') }} color="var(--accent)" />
          <SimpleAction icon="🔄" label="Vérifier les mises à jour" description="Installe les derniers correctifs de sécurité" onClick={() => { window.api.systemOpenUpdates(); addToast('Windows Update ouvert', 'info') }} color="var(--success)" />
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Sécurité" icon="🛡️" onRefresh={scan} loading={loading}>
      {loading && <ScanProgress steps={SCAN_STEPS} ready={scanReady} onDone={() => setLoading(false)} summary={summary} />}
      {!loading && <TipsPanel tips={tips} />}

      {/* Windows Defender */}
      <Section title="Windows Defender" tooltip="Antivirus intégré à Windows. La protection en temps réel surveille en permanence les fichiers et processus pour détecter les menaces.">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10, marginBottom: 14 }}>
          <StatusCard label="Antivirus" active={defender.AntivirusEnabled} onText="Actif" offText="Inactif" />
          <StatusCard label="Protection temps réel" active={defender.RealTimeProtectionEnabled} onText="Activée" offText="Désactivée" />
          <StatusCard label="Contrôle de compte (UAC)" active={uac !== false} onText="Activé" offText="Désactivé" />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
          <InfoCard label="Définitions mises à jour" value={formatDefenderDate(defender.AntivirusSignatureLastUpdated)}
            warn={signatureAge !== null && signatureAge > 7} />
          <InfoCard label="Dernier scan rapide" value={formatDefenderDate(defender.LastQuickScanTime)}
            warn={scanAge !== null && scanAge > 30} />
          <InfoCard label="Âge des définitions" value={signatureAge !== null ? `${signatureAge} jour(s)` : 'Inconnu'}
            warn={signatureAge !== null && signatureAge > 7} />
        </div>
      </Section>

      {/* Firewall */}
      <Section title="Pare-feu Windows" tooltip="Le pare-feu filtre les connexions réseau entrantes et sortantes. Il est essentiel de le garder actif sur tous les profils réseau.">
        {firewall.length === 0 ? (
          <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>Impossible de lire l'état du pare-feu</div>
        ) : (
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            {firewall.map((f, i) => (
              <div key={i} style={{ background: 'var(--surface)', border: `1px solid ${f.Enabled ? 'var(--success)' : 'var(--danger)'}`, borderRadius: 'var(--radius)', padding: '10px 16px', minWidth: 130, textAlign: 'center' }}>
                <div style={{ fontSize: 22, marginBottom: 4 }}>{f.Enabled ? '🛡️' : '⚠️'}</div>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 2 }}>{f.Name}</div>
                <div style={{ fontSize: 12, color: f.Enabled ? 'var(--success)' : 'var(--danger)', fontWeight: 700 }}>
                  {f.Enabled ? 'Activé' : 'Désactivé'}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* Windows Update */}
      <Section title="Mises à jour Windows" tooltip="Les mises à jour Windows contiennent des correctifs de sécurité critiques. Les laisser en attente expose votre PC à des vulnérabilités connues.">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 16px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
          <span style={{ fontSize: 28 }}>{updates >= 10 ? '🔴' : updates > 0 ? '🟡' : '✅'}</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 600, marginBottom: 2 }}>
              {updates === 0 ? 'Système à jour' : `${updates} mise(s) à jour en attente`}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {updates === 0 ? 'Tous les correctifs de sécurité sont installés.' : updates >= 10 ? 'Correctifs de sécurité critiques non installés — risque élevé.' : 'Installez les mises à jour pour rester protégé.'}
            </div>
          </div>
          <button onClick={() => window.api.systemOpenUpdates()} style={{ padding: '7px 14px', background: 'var(--accent)', color: '#fff', borderRadius: 'var(--radius)', fontWeight: 600, fontSize: 12 }}>
            Windows Update
          </button>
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

function StatusCard({ label, active, onText, offText }) {
  return (
    <div style={{ background: 'var(--surface)', border: `1px solid ${active ? 'var(--success)' : 'var(--danger)'}`, borderRadius: 'var(--radius)', padding: '10px 14px' }}>
      <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 4 }}>{label}</div>
      <div style={{ fontWeight: 700, fontSize: 13, color: active ? 'var(--success)' : 'var(--danger)' }}>
        {active ? `✓ ${onText}` : `✗ ${offText}`}
      </div>
    </div>
  )
}

function InfoCard({ label, value, warn }) {
  return (
    <div style={{ background: 'var(--surface)', border: `1px solid ${warn ? 'var(--warning)' : 'var(--border)'}`, borderRadius: 'var(--radius)', padding: '10px 14px' }}>
      <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 4 }}>{label}</div>
      <div style={{ fontWeight: 600, fontSize: 13, color: warn ? 'var(--warning)' : 'var(--text)' }}>{value}</div>
    </div>
  )
}
