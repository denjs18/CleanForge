import { useState, useEffect, useCallback, useMemo } from 'react'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import { useAppMode } from '../contexts/AppModeContext.jsx'

function HealthBar({ pct }) {
  const color = pct >= 80 ? 'var(--success)' : pct >= 50 ? 'var(--warning)' : 'var(--danger)'
  return (
    <div style={{ marginBottom: 16 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
        <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>Santé de la batterie</span>
        <span style={{ fontWeight: 700, fontSize: 18, color }}>{pct}%</span>
      </div>
      <div style={{ height: 12, background: 'var(--surface2)', borderRadius: 6, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 6, transition: 'width 0.5s' }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 10, color: 'var(--text-dim)' }}>
        <span>0%</span>
        <span style={{ color: 'var(--danger)' }}>50%</span>
        <span style={{ color: 'var(--warning)' }}>80%</span>
        <span style={{ color: 'var(--success)' }}>100%</span>
      </div>
    </div>
  )
}

export default function BatteryTab({ addToast, onBadgeUpdate }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)

  const scan = useCallback(async () => {
    setLoading(true)
    try {
      const result = await window.api.batteryScan()
      setData(result)
      if (!result.isLaptop) {
        onBadgeUpdate?.(0)
        return
      }
      const health = result.healthPct ?? 100
      onBadgeUpdate?.(health < 50 ? 1 : 0)
    } catch (e) {
      addToast('Erreur scan batterie: ' + e.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [addToast, onBadgeUpdate])

  useEffect(() => { scan() }, [scan])

  const tips = useMemo(() => {
    if (!data?.isLaptop) return []
    const t = []
    const { healthPct, status, cycles } = data
    if (healthPct < 50) t.push({
      level: 'critical',
      title: `Batterie dégradée : ${healthPct}% de capacité originale`,
      body: `Votre batterie a perdu plus de la moitié de sa capacité. L'autonomie est très réduite. Envisagez de remplacer la batterie pour retrouver une bonne autonomie.`,
    })
    else if (healthPct < 80) t.push({
      level: 'warning',
      title: `Batterie à ${healthPct}% de sa capacité`,
      body: `La batterie vieillit normalement. Pour prolonger sa durée de vie, évitez de la laisser à 0% ou 100% trop longtemps. L'idéal est entre 20% et 80%.`,
    })
    else t.push({
      level: 'good',
      title: `Batterie en bonne santé (${healthPct}%)`,
      body: `Votre batterie conserve la majorité de sa capacité originale. Continuez à éviter les cycles de charge complets répétés.`,
    })
    if (status === 'Charging') t.push({
      level: 'info',
      title: 'En charge',
      body: 'La batterie est en cours de charge. Débranchez le chargeur une fois à 80-90% pour préserver la longévité.',
    })
    if (cycles && cycles > 500) t.push({
      level: 'warning',
      title: `${cycles} cycles de charge`,
      body: 'La plupart des batteries laptop sont conçues pour 500-1000 cycles. À ce stade, une dégradation de capacité est normale.',
    })
    return t
  }, [data])

  const { mode } = useAppMode()

  if (!data) return <TabLayout title="Batterie" icon="🔋" onRefresh={scan} loading={loading}><div /></TabLayout>
  if (!data.isLaptop) return (
    <TabLayout title="Batterie" icon="🔋" onRefresh={scan} loading={loading}>
      <div style={{ padding: '40px 20px', textAlign: 'center', color: 'var(--text-dim)' }}>
        <div style={{ fontSize: 48, marginBottom: 12 }}>🖥️</div>
        <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>Appareil de bureau détecté</div>
        <div style={{ fontSize: 13 }}>L'onglet Batterie n'est disponible que sur les laptops.</div>
      </div>
    </TabLayout>
  )

  const { healthPct, chargeLevel, status, cycles, designCapacity, fullChargeCapacity, voltage } = data
  const statusIcon = { Charging: '🔌', Discharging: '🔋', Full: '✅', Unknown: '❓' }[status] || '❓'
  const statusLabel = { Charging: 'En charge', Discharging: 'Sur batterie', Full: 'Plein', Unknown: 'Inconnu' }[status] || status

  if (mode === 'simple') {
    const healthColor = healthPct == null ? 'var(--text-dim)' : healthPct >= 80 ? 'var(--success)' : healthPct >= 50 ? 'var(--warning)' : 'var(--danger)'
    const chargeColor = chargeLevel == null ? 'var(--text-dim)' : chargeLevel > 20 ? 'var(--success)' : 'var(--danger)'
    return (
      <TabLayout title="Batterie" icon="🔋" onRefresh={scan} loading={loading}>
        <div style={{ maxWidth: 440 }}>
          <div style={{ textAlign: 'center', padding: '24px 20px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 16, marginBottom: 20 }}>
            <div style={{ fontSize: 48, marginBottom: 12 }}>{statusIcon}</div>
            <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 6 }}>{statusLabel}</div>
            {chargeLevel != null && (
              <>
                <div style={{ height: 12, background: 'var(--surface2)', borderRadius: 6, overflow: 'hidden', margin: '14px 0 8px' }}>
                  <div style={{ height: '100%', width: `${chargeLevel}%`, background: chargeColor, borderRadius: 6, transition: 'width 0.4s' }} />
                </div>
                <div style={{ fontSize: 28, fontWeight: 700, color: chargeColor }}>{chargeLevel}%</div>
              </>
            )}
          </div>
          {healthPct != null && (
            <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, padding: '16px 18px' }}>
              <div style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 8 }}>État de santé de la batterie</div>
              <div style={{ height: 10, background: 'var(--surface2)', borderRadius: 5, overflow: 'hidden', marginBottom: 8 }}>
                <div style={{ height: '100%', width: `${healthPct}%`, background: healthColor, borderRadius: 5 }} />
              </div>
              <div style={{ fontSize: 16, fontWeight: 700, color: healthColor }}>
                {healthPct >= 80 ? `✅ Bonne santé (${healthPct}%)` : healthPct >= 50 ? `⚠ Batterie à ${healthPct}% de sa capacité d'origine` : `🔴 Batterie très usée (${healthPct}% restant)`}
              </div>
              {healthPct < 80 && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>Envisage de remplacer ta batterie pour retrouver une bonne autonomie.</div>}
            </div>
          )}
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Batterie" icon="🔋" onRefresh={scan} loading={loading}>
      <TipsPanel tips={tips} />

      {/* Status card */}
      <div style={{
        display: 'flex', gap: 16, alignItems: 'center', padding: '16px 20px',
        background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', marginBottom: 20,
      }}>
        <span style={{ fontSize: 42 }}>{statusIcon}</span>
        <div>
          <div style={{ fontWeight: 700, fontSize: 16, marginBottom: 4 }}>{statusLabel}</div>
          <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
            {chargeLevel != null ? `Niveau actuel : ${chargeLevel}%` : 'Niveau inconnu'}
          </div>
        </div>
        {chargeLevel != null && (
          <div style={{ marginLeft: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
            <div style={{ fontWeight: 700, fontSize: 28, color: chargeLevel > 20 ? 'var(--success)' : 'var(--danger)' }}>{chargeLevel}%</div>
            <div style={{ height: 6, width: 120, background: 'var(--surface2)', borderRadius: 3, overflow: 'hidden', marginTop: 4 }}>
              <div style={{ height: '100%', width: `${chargeLevel}%`, background: chargeLevel > 20 ? 'var(--success)' : 'var(--danger)', borderRadius: 3 }} />
            </div>
          </div>
        )}
      </div>

      {/* Health */}
      <Section title="Santé de la batterie">
        {healthPct != null ? <HealthBar pct={healthPct} /> : (
          <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>Données de santé non disponibles</div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 10 }}>
          <InfoCard label="Capacité d'origine" value={designCapacity ? `${Math.round(designCapacity / 1000)} mWh` : '—'} />
          <InfoCard label="Capacité actuelle" value={fullChargeCapacity ? `${Math.round(fullChargeCapacity / 1000)} mWh` : '—'} />
          <InfoCard label="Cycles de charge" value={cycles != null ? `${cycles}` : '—'} />
          <InfoCard label="Tension" value={voltage ? `${(voltage / 1000).toFixed(2)} V` : '—'} />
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

function InfoCard({ label, value }) {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '10px 14px' }}>
      <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 3 }}>{label}</div>
      <div style={{ fontWeight: 600, fontSize: 14 }}>{value}</div>
    </div>
  )
}
