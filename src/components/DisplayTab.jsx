import { useState, useEffect, useCallback, useMemo } from 'react'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import { useAppMode } from '../contexts/AppModeContext.jsx'

export default function DisplayTab({ addToast, onBadgeUpdate }) {
  const [displays, setDisplays] = useState([])
  const [loading, setLoading] = useState(false)

  const scan = useCallback(async () => {
    setLoading(true)
    try {
      const result = await window.api.displayScan()
      const arr = Array.isArray(result) ? result : []
      setDisplays(arr)
      const issues = arr.filter(d => d.resolutionMismatch || d.refreshMismatch).length
      onBadgeUpdate?.(issues)
    } catch (e) {
      addToast('Erreur scan écrans: ' + e.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [addToast, onBadgeUpdate])

  useEffect(() => { scan() }, [scan])

  const issues = displays.filter(d => d.resolutionMismatch || d.refreshMismatch)

  const tips = useMemo(() => {
    if (displays.length === 0) return []
    const t = []
    if (issues.length > 0) {
      issues.forEach(d => {
        if (d.resolutionMismatch) t.push({
          level: 'warning',
          title: `${d.name} : résolution non native`,
          body: `L'écran tourne à ${d.currentResolution} mais sa résolution native est ${d.nativeResolution}. Une résolution non native rend l'image floue. Changez-la dans les paramètres d'affichage.`,
        })
        if (d.refreshMismatch) t.push({
          level: 'info',
          title: `${d.name} : fréquence non maximale`,
          body: `L'écran est à ${d.currentRefresh}Hz mais supporte jusqu'à ${d.maxRefresh}Hz. Une fréquence plus haute donne un affichage plus fluide — changez-la dans les paramètres d'affichage.`,
        })
      })
    } else {
      t.push({
        level: 'good',
        title: 'Paramètres d\'affichage optimaux',
        body: `${displays.length > 1 ? 'Tous les écrans utilisent' : 'L\'écran utilise'} la résolution native et la fréquence maximale.`,
      })
    }
    return t
  }, [displays, issues])

  const { mode } = useAppMode()

  if (mode === 'simple') {
    const allGood = issues.length === 0
    return (
      <TabLayout title="Écrans" icon="🖥️" onRefresh={scan} loading={loading}>
        <div style={{ maxWidth: 480 }}>
          {allGood ? (
            <div style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid var(--success)', borderRadius: 12, padding: '16px 18px', marginBottom: 20, fontSize: 14, color: 'var(--success)', fontWeight: 600 }}>
              ✅ Tes écrans sont configurés de façon optimale
            </div>
          ) : (
            <div style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid var(--warning)', borderRadius: 12, padding: '16px 18px', marginBottom: 20, fontSize: 14, color: 'var(--warning)', fontWeight: 600 }}>
              ⚠ Tes paramètres d'affichage peuvent être améliorés
            </div>
          )}
          {issues.map((d, i) => (
            <div key={i} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10, padding: '14px 16px', marginBottom: 10 }}>
              <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>{d.name}</div>
              {d.resolutionMismatch && <div style={{ fontSize: 13, color: 'var(--warning)', marginBottom: 4 }}>🖥️ L'image est floue — ta résolution n'est pas au maximum ({d.nativeResolution} recommandé)</div>}
              {d.refreshMismatch && <div style={{ fontSize: 13, color: 'var(--accent)' }}>🔄 L'affichage peut être plus fluide — passe à {d.maxRefresh}Hz</div>}
            </div>
          ))}
          <button onClick={() => { window.api.displayOpenSettings(); addToast('Paramètres d\'affichage ouverts', 'info') }}
            style={{ padding: '12px 24px', background: 'var(--accent)', color: '#fff', borderRadius: 50, fontWeight: 700, fontSize: 14 }}>
            🖥️ Régler l'affichage
          </button>
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Écrans" icon="🖥️" onRefresh={scan} loading={loading}>
      <TipsPanel tips={tips} />

      <div style={{ display: 'flex', gap: 10, marginBottom: 16, alignItems: 'center' }}>
        <button
          onClick={() => { window.api.displayOpenSettings(); addToast('Paramètres d\'affichage ouverts', 'info') }}
          style={{ padding: '7px 14px', background: 'var(--accent)', color: '#fff', borderRadius: 'var(--radius)', fontWeight: 600, fontSize: 12 }}
        >
          🖥️ Paramètres d'affichage Windows
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {displays.length === 0 && !loading && (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-dim)', fontSize: 13 }}>
            Aucun écran détecté
          </div>
        )}
        {displays.map((d, i) => (
          <div key={i} style={{
            background: 'var(--surface)',
            border: `1px solid ${d.resolutionMismatch || d.refreshMismatch ? 'var(--warning)' : 'var(--border)'}`,
            borderRadius: 'var(--radius-lg)', overflow: 'hidden',
          }}>
            {/* Header */}
            <div style={{ padding: '12px 16px', background: 'var(--surface2)', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 20 }}>🖥️</span>
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{d.name || `Écran ${i + 1}`}</div>
                {d.deviceId && <div style={{ fontSize: 11, color: 'var(--text-dim)', fontFamily: 'monospace' }}>{d.deviceId}</div>}
              </div>
              {(d.resolutionMismatch || d.refreshMismatch) && (
                <span style={{ marginLeft: 'auto', fontSize: 10, padding: '2px 8px', background: 'rgba(242,185,75,0.12)', color: 'var(--warning)', borderRadius: 4, fontWeight: 700 }}>
                  Optimisation possible
                </span>
              )}
            </div>

            {/* Details */}
            <div style={{ padding: '14px 16px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
              <InfoCard
                label="Résolution actuelle"
                value={d.currentResolution || '—'}
                warn={d.resolutionMismatch}
              />
              <InfoCard
                label="Résolution native"
                value={d.nativeResolution || '—'}
                good={!d.resolutionMismatch && !!d.nativeResolution}
              />
              <InfoCard
                label="Fréquence actuelle"
                value={d.currentRefresh ? `${d.currentRefresh} Hz` : '—'}
                warn={d.refreshMismatch}
              />
              <InfoCard
                label="Fréquence maximale"
                value={d.maxRefresh ? `${d.maxRefresh} Hz` : '—'}
                good={!d.refreshMismatch && !!d.maxRefresh}
              />
              {d.bits && <InfoCard label="Profondeur couleur" value={`${d.bits} bits`} />}
              {d.driver && <InfoCard label="Pilote vidéo" value={d.driver} />}
            </div>

            {/* Warnings */}
            {d.resolutionMismatch && (
              <div style={{ margin: '0 16px 12px', padding: '8px 12px', background: 'rgba(242,185,75,0.08)', border: '1px solid rgba(242,185,75,0.3)', borderRadius: 'var(--radius)', fontSize: 12, color: 'var(--warning)' }}>
                ⚠ La résolution actuelle ({d.currentResolution}) diffère de la résolution native ({d.nativeResolution}).
                Une résolution non native rend l'image floue.
              </div>
            )}
            {d.refreshMismatch && (
              <div style={{ margin: `0 16px ${d.resolutionMismatch ? '0' : '12px'}`, marginBottom: 12, padding: '8px 12px', background: 'rgba(31,166,160,0.07)', border: '1px solid rgba(31,166,160,0.25)', borderRadius: 'var(--radius)', fontSize: 12, color: 'var(--accent)' }}>
                ℹ La fréquence actuelle ({d.currentRefresh}Hz) est inférieure au maximum supporté ({d.maxRefresh}Hz).
                Passez à {d.maxRefresh}Hz pour un affichage plus fluide.
              </div>
            )}
          </div>
        ))}
      </div>
    </TabLayout>
  )
}

function InfoCard({ label, value, warn, good }) {
  const valueColor = warn ? 'var(--warning)' : good ? 'var(--success)' : 'var(--text)'
  return (
    <div style={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '8px 12px' }}>
      <div style={{ fontSize: 10, color: 'var(--text-dim)', marginBottom: 3, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
      <div style={{ fontWeight: 600, fontSize: 13, color: valueColor }}>{value}</div>
    </div>
  )
}
