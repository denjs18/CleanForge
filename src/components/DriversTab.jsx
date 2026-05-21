import { useState, useEffect, useCallback, useMemo } from 'react'
import { formatDriverDate } from '../utils/format.js'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import ScanProgress from './ui/ScanProgress.jsx'
import { useAppMode } from '../contexts/AppModeContext.jsx'

const SCAN_STEPS = [
  { label: 'Lecture des pilotes système...', from: 0 },
  { label: 'Analyse des pilotes audio...', from: 15 },
  { label: 'Analyse des pilotes réseau et Bluetooth...', from: 35 },
  { label: 'Analyse des pilotes graphiques...', from: 55 },
  { label: 'Vérification des dates et versions...', from: 75 },
  { label: 'Génération des recommandations...', from: 90 },
]

export default function DriversTab({ addToast, onBadgeUpdate }) {
  const [drivers, setDrivers] = useState([])
  const [unsigned, setUnsigned] = useState([])
  const [loading, setLoading] = useState(false)
  const [scanReady, setScanReady] = useState(false)
  const [summary, setSummary] = useState('')
  const [filter, setFilter] = useState('')
  const [view, setView] = useState('all')

  const scan = useCallback(async () => {
    setLoading(true)
    setScanReady(false)
    setSummary('')
    try {
      const [all, uns] = await Promise.all([
        window.api.driversScan(),
        window.api.driversUnsigned(),
      ])
      const unsArr = Array.isArray(uns) ? uns : uns ? [uns] : []
      const allArr = Array.isArray(all) ? all : [all]
      setDrivers(allArr)
      setUnsigned(unsArr)
      onBadgeUpdate?.(unsArr.length)
      setSummary(`${allArr.length} pilotes analysés`)
      setScanReady(true)
    } catch (e) {
      addToast('Erreur scan pilotes: ' + e.message, 'error')
      setLoading(false)
    }
  }, [addToast, onBadgeUpdate])

  useEffect(() => { scan() }, [scan])

  const tips = useMemo(() => {
    if (drivers.length === 0) return []
    const t = []

    if (unsigned.length > 0) t.push({
      level: 'critical',
      title: `${unsigned.length} pilote(s) non signé(s) détecté(s)`,
      body: `Un pilote non signé n'a pas été validé par Microsoft. Cela peut indiquer un pilote corrompu, obsolète ou malveillant. Ces pilotes peuvent provoquer des écrans bleus (BSOD) ou des failles de sécurité. Identifiez-les dans l'onglet "Non signés" et mettez-les à jour via le site du fabricant de votre PC.`,
    })

    // Pilotes très anciens (avant 2018)
    const old = drivers.filter(d => {
      const s = String(d.DriverDate || '')
      return s.length >= 4 && parseInt(s.slice(0, 4)) < 2018
    })
    if (old.length > 5) t.push({
      level: 'warning',
      title: `${old.length} pilotes datent d'avant 2018`,
      body: `Des pilotes anciens peuvent manquer de correctifs de sécurité et provoquer des instabilités. Rendez-vous sur le site de votre fabricant (Dell, HP, Lenovo, ASUS…) ou utilisez Windows Update pour les mettre à jour.`,
    })

    if (unsigned.length === 0 && old.length <= 5) t.push({
      level: 'good',
      title: 'Pilotes en bon état',
      body: `Tous vos ${drivers.length} pilotes sont signés numériquement par Microsoft. Un pilote signé garantit qu'il n'a pas été modifié et qu'il est compatible avec votre version de Windows.`,
    })

    t.push({
      level: 'info',
      title: 'À quoi servent les pilotes ?',
      body: `Les pilotes (drivers) sont des logiciels qui permettent à Windows de communiquer avec votre matériel : carte graphique, son, réseau, USB, etc. Sans eux, les périphériques ne fonctionnent pas. Les maintenir à jour améliore les performances et la stabilité.`,
    })

    return t
  }, [drivers, unsigned])

  const displayed = (view === 'unsigned' ? unsigned : drivers).filter(d =>
    !filter || (d.DeviceName || '').toLowerCase().includes(filter.toLowerCase()) ||
    (d.Manufacturer || '').toLowerCase().includes(filter.toLowerCase()) ||
    (d.DeviceClass || '').toLowerCase().includes(filter.toLowerCase())
  )

  const { mode } = useAppMode()

  if (mode === 'simple') {
    const FRIENDLY_CLASS = {
      Display: 'Carte graphique', AudioEndpoint: 'Son', Net: 'Wi-Fi / Réseau', DiskDrive: 'Disque dur',
      Keyboard: 'Clavier', Mouse: 'Souris', Bluetooth: 'Bluetooth', USB: 'Port USB', Monitor: 'Écran',
      Processor: 'Processeur', Camera: 'Caméra', Printer: 'Imprimante',
    }
    const simplified = drivers.slice(0, 20).map(d => {
      const label = FRIENDLY_CLASS[d.DeviceClass] || (d.DeviceClass || d.DeviceName || 'Composant')
      const isOld = (() => { const s = String(d.DriverDate || ''); return s.length >= 4 && parseInt(s.slice(0,4)) < 2020 })()
      const notSigned = d.IsSigned === false
      const status = notSigned
        ? { icon: '🔴', label: 'Mise à jour recommandée', color: 'var(--danger)' }
        : isOld
        ? { icon: '🟠', label: 'Peut être amélioré', color: 'var(--warning)' }
        : { icon: '✅', label: 'À jour', color: 'var(--success)' }
      return { label, name: d.DeviceName, status }
    })
    return (
      <TabLayout title="Logiciels matériel" icon="🔧" onRefresh={scan} loading={loading}>
        <div style={{ maxWidth: 560 }}>
          {unsigned.length > 0 && (
            <div style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid var(--danger)', borderRadius: 12, padding: '12px 16px', marginBottom: 20, fontSize: 14, color: 'var(--danger)', fontWeight: 600 }}>
              🔴 {unsigned.length} logiciel(s) matériel à mettre à jour pour la sécurité de ton PC
            </div>
          )}
          {unsigned.length === 0 && (
            <div style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid var(--success)', borderRadius: 12, padding: '12px 16px', marginBottom: 20, fontSize: 14, color: 'var(--success)', fontWeight: 600 }}>
              ✅ Tous les logiciels matériel sont en ordre
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 20 }}>
            {simplified.map((d, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10 }}>
                <span style={{ fontSize: 20 }}>{d.status.icon}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>{d.label}</div>
                  <div style={{ fontSize: 12, color: d.status.color, fontWeight: 500 }}>{d.status.label}</div>
                </div>
              </div>
            ))}
          </div>
          <button
            onClick={() => { window.api.driversOpenDevMgr() }}
            style={{ padding: '12px 24px', background: 'var(--accent)', color: '#fff', borderRadius: 50, fontWeight: 700, fontSize: 14 }}
          >
            🔧 Comment mettre à jour ?
          </button>
          <div style={{ marginTop: 12, fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6 }}>
            Ouvre le Gestionnaire de périphériques → clic droit sur un composant → "Mettre à jour le pilote" → "Rechercher automatiquement".
          </div>
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Pilotes" icon="🔧" onRefresh={scan} loading={loading}>
      {loading && <ScanProgress steps={SCAN_STEPS} ready={scanReady} onDone={() => setLoading(false)} summary={summary} />}
      {!loading && <TipsPanel tips={tips} />}
      {/* Stats */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <StatChip label="Total pilotes" value={drivers.length} color="var(--accent)" />
        <StatChip label="Non signés" value={unsigned.length} color={unsigned.length > 0 ? 'var(--danger)' : 'var(--success)'} />
        <button
          onClick={() => { window.api.driversOpenDevMgr(); addToast('Gestionnaire de périphériques ouvert', 'info') }}
          style={{
            padding: '6px 14px',
            background: 'var(--surface2)',
            border: '1px solid var(--border)',
            color: 'var(--text-muted)',
            borderRadius: 'var(--radius)',
            fontSize: 12,
            fontWeight: 500,
          }}
        >
          🖥️ Gestionnaire de périphériques
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, alignItems: 'center' }}>
        <input
          type="text"
          placeholder="Filtrer par nom, fabricant, classe…"
          value={filter}
          onChange={e => setFilter(e.target.value)}
          style={{
            flex: 1,
            padding: '7px 12px',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius)',
            color: 'var(--text)',
            fontSize: 13,
            outline: 'none',
          }}
        />
        <ViewToggle value={view} onChange={setView} options={[
          { id: 'all', label: `Tous (${drivers.length})` },
          { id: 'unsigned', label: `Non signés (${unsigned.length})`, danger: unsigned.length > 0 },
        ]} />
      </div>

      {unsigned.length > 0 && view === 'all' && (
        <div style={{
          padding: '10px 14px',
          background: 'rgba(231,111,111,0.08)',
          border: '1px solid rgba(231,111,111,0.3)',
          borderRadius: 'var(--radius)',
          marginBottom: 14,
          fontSize: 13,
          color: 'var(--danger)',
        }}>
          ⚠️ {unsigned.length} pilote(s) non signé(s) détecté(s) — potentiellement dangereux
        </div>
      )}

      {/* Table */}
      <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ background: 'var(--surface2)', borderBottom: '1px solid var(--border)' }}>
              {['Périphérique', 'Classe', 'Fabricant', 'Version', 'Date', 'Signé'].map(h => (
                <th key={h} style={{ padding: '9px 12px', textAlign: 'left', fontWeight: 600, color: 'var(--text-dim)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {displayed.length === 0 ? (
              <tr><td colSpan={6} style={{ padding: 24, textAlign: 'center', color: 'var(--text-dim)' }}>
                {loading ? 'Chargement…' : 'Aucun pilote trouvé'}
              </td></tr>
            ) : displayed.slice(0, 200).map((d, i) => (
              <tr key={i} style={{
                borderBottom: '1px solid var(--border)',
                background: d.IsSigned === false ? 'rgba(231,111,111,0.05)' : 'transparent',
              }}>
                <td style={{ padding: '8px 12px', maxWidth: 240, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={d.DeviceName}>
                  {d.DeviceName || '—'}
                </td>
                <td style={{ padding: '8px 12px', color: 'var(--text-muted)' }}>{d.DeviceClass || '—'}</td>
                <td style={{ padding: '8px 12px', color: 'var(--text-muted)', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.Manufacturer || '—'}</td>
                <td style={{ padding: '8px 12px', fontFamily: 'monospace', color: 'var(--text-dim)', fontSize: 11 }}>{d.DriverVersion || '—'}</td>
                <td style={{ padding: '8px 12px', color: 'var(--text-dim)', fontSize: 11 }}>{formatDriverDate(d.DriverDate)}</td>
                <td style={{ padding: '8px 12px' }}>
                  <span style={{
                    padding: '2px 6px',
                    borderRadius: 4,
                    fontSize: 10,
                    fontWeight: 700,
                    background: d.IsSigned === false ? 'rgba(231,111,111,0.15)' : 'rgba(63,174,106,0.15)',
                    color: d.IsSigned === false ? 'var(--danger)' : 'var(--success)',
                  }}>
                    {d.IsSigned === false ? 'NON' : 'OUI'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {displayed.length > 200 && (
          <div style={{ padding: '8px 12px', color: 'var(--text-dim)', fontSize: 12, textAlign: 'center' }}>
            Affichage limité à 200 résultats · filtrez pour en voir plus
          </div>
        )}
      </div>
    </TabLayout>
  )
}

function StatChip({ label, value, color }) {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '8px 14px', display: 'flex', gap: 8, alignItems: 'center' }}>
      <span style={{ fontSize: 20, fontWeight: 700, color }}>{value}</span>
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
            color: value === o.id ? 'var(--text)' : 'var(--text-muted)',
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
