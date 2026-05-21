import { useState, useEffect, useCallback, useMemo } from 'react'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import { useAppMode } from '../contexts/AppModeContext.jsx'

const PLAN_META = {
  'a1841308-3541-4fab-bc81-f71556f20b4a': { label: 'Économie d\'énergie', icon: '🔋', desc: 'Réduit les performances pour économiser l\'énergie. Idéal sur batterie.', color: 'var(--success)' },
  '381b4222-f694-41f0-9685-ff5bb260df2e': { label: 'Équilibré', icon: '⚖️', desc: 'Compromis entre performance et consommation. Recommandé pour un usage quotidien.', color: 'var(--info)' },
  '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c': { label: 'Haute performance', icon: '⚡', desc: 'Performance maximale. Consomme plus d\'énergie. Idéal pour les jeux et le rendu.', color: 'var(--warning)' },
  'e9a42b02-d5df-448d-aa00-03f14749eb61': { label: 'Performances optimales', icon: '🚀', desc: 'Mode "ultimate" — performances maximales, latence minimale. Désactive certaines économies.', color: 'var(--danger)' },
}

export default function PowerTab({ addToast, onBadgeUpdate }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [switching, setSwitching] = useState(false)

  const scan = useCallback(async () => {
    setLoading(true)
    try {
      const result = await window.api.powerScan()
      setData(result)
      onBadgeUpdate?.(0)
    } catch (e) {
      addToast('Erreur scan alimentation: ' + e.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [addToast, onBadgeUpdate])

  useEffect(() => { scan() }, [scan])

  const handleSetPlan = async (guid) => {
    setSwitching(guid)
    try {
      await window.api.powerSetPlan(guid)
      addToast(`Profil "${getPlanLabel(guid)}" activé`, 'success')
      scan()
    } catch (e) {
      addToast('Erreur changement profil: ' + e.message, 'error')
    } finally {
      setSwitching(null)
    }
  }

  const handleSleepSetting = async (setting, value) => {
    try {
      await window.api.powerSetSleepSetting(setting, value)
      addToast('Paramètre mis à jour', 'success')
      scan()
    } catch (e) {
      addToast('Erreur: ' + e.message, 'error')
    }
  }

  const plans = data?.plans || []
  const activePlan = data?.activePlan || ''
  const sleepSettings = data?.sleepSettings || {}

  const tips = useMemo(() => {
    if (!data) return []
    const t = []
    const meta = PLAN_META[activePlan?.toLowerCase()]
    if (meta) {
      t.push({
        level: 'info',
        title: `Profil actuel : ${meta.label}`,
        body: meta.desc,
      })
    }
    if (activePlan?.toLowerCase() === 'a1841308-3541-4fab-bc81-f71556f20b4a') {
      t.push({
        level: 'warning',
        title: 'Mode économie d\'énergie actif sur secteur',
        body: 'Si votre PC est branché sur secteur, le mode Haute Performance vous donnera de meilleures performances sans impact sur la durée de vie du matériel.',
      })
    }
    return t
  }, [data, activePlan])

  const { mode } = useAppMode()

  const SIMPLE_PLANS = [
    { key: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c', icon: '⚡', label: 'Haute performance', desc: 'Pour jouer ou travailler avec des logiciels lourds' },
    { key: '381b4222-f694-41f0-9685-ff5bb260df2e', icon: '⚖️', label: 'Équilibré', desc: 'Pour une utilisation quotidienne normale' },
    { key: 'a1841308-3541-4fab-bc81-f71556f20b4a', icon: '🔋', label: 'Économie d\'énergie', desc: 'Pour prolonger la batterie ou réduire la facture électrique' },
  ]

  if (mode === 'simple') {
    const currentPlanGuid = activePlan?.toLowerCase()
    const currentSimple = SIMPLE_PLANS.find(p => p.key === currentPlanGuid)
    return (
      <TabLayout title="Alimentation" icon="⚡" onRefresh={scan} loading={loading}>
        <div style={{ maxWidth: 480 }}>
          {currentSimple && (
            <div style={{ background: 'rgba(99,102,241,0.1)', border: '1px solid #6366f1', borderRadius: 12, padding: '14px 18px', marginBottom: 20, fontSize: 14 }}>
              <span style={{ fontWeight: 700, color: '#818cf8' }}>{currentSimple.icon} Mode actuel : {currentSimple.label}</span>
            </div>
          )}
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-dim)', marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Choisir un mode
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {SIMPLE_PLANS.map(plan => {
              const isActive = plan.key === currentPlanGuid
              const matchingPlan = plans.find(p => p.guid?.toLowerCase() === plan.key)
              return (
                <button key={plan.key} onClick={() => matchingPlan && handleSetPlan(matchingPlan.guid)}
                  disabled={isActive || switching === matchingPlan?.guid}
                  style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 18px', background: isActive ? 'rgba(99,102,241,0.1)' : 'var(--surface)', border: `2px solid ${isActive ? '#6366f1' : 'var(--border)'}`, borderRadius: 12, textAlign: 'left', cursor: isActive ? 'default' : 'pointer' }}>
                  <span style={{ fontSize: 28 }}>{plan.icon}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, color: isActive ? '#818cf8' : 'var(--text)' }}>{plan.label} {isActive && '✓'}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{plan.desc}</div>
                  </div>
                  {!isActive && <span style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>Activer</span>}
                </button>
              )
            })}
          </div>
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Alimentation" icon="⚡" onRefresh={scan} loading={loading}>
      <TipsPanel tips={tips} />

      {/* Power plans */}
      <Section title="Profils d'alimentation">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {plans.length === 0 && !loading && (
            <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>Aucun profil détecté</div>
          )}
          {plans.map(plan => {
            const guid = plan.guid?.toLowerCase()
            const meta = PLAN_META[guid] || { label: plan.name, icon: '⚙️', desc: '', color: 'var(--text-dim)' }
            const isActive = guid === activePlan?.toLowerCase()
            return (
              <div
                key={plan.guid}
                style={{
                  display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px',
                  background: isActive ? `${meta.color}18` : 'var(--surface)',
                  border: `1px solid ${isActive ? meta.color : 'var(--border)'}`,
                  borderRadius: 'var(--radius)',
                }}
              >
                <span style={{ fontSize: 28 }}>{meta.icon}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 600, fontSize: 14, color: isActive ? meta.color : 'var(--text)', marginBottom: 2 }}>
                    {meta.label || plan.name}
                    {isActive && <span style={{ marginLeft: 8, fontSize: 10, padding: '1px 6px', background: meta.color, color: '#fff', borderRadius: 3, fontWeight: 700 }}>ACTIF</span>}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>{meta.desc}</div>
                </div>
                {!isActive && (
                  <button
                    onClick={() => handleSetPlan(plan.guid)}
                    disabled={switching === plan.guid}
                    style={{ padding: '7px 16px', background: meta.color, color: '#fff', borderRadius: 'var(--radius)', fontWeight: 600, fontSize: 12, opacity: switching === plan.guid ? 0.6 : 1 }}
                  >
                    {switching === plan.guid ? '…' : 'Activer'}
                  </button>
                )}
              </div>
            )
          })}
        </div>
        <button
          onClick={() => { window.api.powerOpenSettings(); addToast('Paramètres d\'alimentation ouverts', 'info') }}
          style={{ marginTop: 10, padding: '7px 14px', background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text-muted)', borderRadius: 'var(--radius)', fontSize: 12 }}
        >
          ⚙️ Paramètres avancés Windows
        </button>
      </Section>

      {/* Sleep settings */}
      <Section title="Paramètres de mise en veille">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <SleepRow
            label="Extinction écran (sur secteur)"
            value={sleepSettings.monitorAC}
            onChange={v => handleSleepSetting('monitor-ac', v)}
          />
          <SleepRow
            label="Extinction écran (sur batterie)"
            value={sleepSettings.monitorDC}
            onChange={v => handleSleepSetting('monitor-dc', v)}
          />
          <SleepRow
            label="Mise en veille système (sur secteur)"
            value={sleepSettings.standbyAC}
            onChange={v => handleSleepSetting('standby-ac', v)}
          />
          <SleepRow
            label="Mise en veille système (sur batterie)"
            value={sleepSettings.standbyDC}
            onChange={v => handleSleepSetting('standby-dc', v)}
          />
        </div>
      </Section>
    </TabLayout>
  )
}

function SleepRow({ label, value, onChange }) {
  const opts = [
    { v: 0, label: 'Jamais' },
    { v: 1, label: '1 min' },
    { v: 5, label: '5 min' },
    { v: 10, label: '10 min' },
    { v: 15, label: '15 min' },
    { v: 20, label: '20 min' },
    { v: 30, label: '30 min' },
    { v: 45, label: '45 min' },
    { v: 60, label: '1 heure' },
    { v: 120, label: '2 heures' },
  ]
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 14px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
      <span style={{ flex: 1, fontSize: 13, color: 'var(--text-muted)' }}>{label}</span>
      <select
        value={value ?? ''}
        onChange={e => onChange(parseInt(e.target.value))}
        style={{ padding: '5px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', color: 'var(--text)', fontSize: 12 }}
      >
        {value == null && <option value="">—</option>}
        {opts.map(o => <option key={o.v} value={o.v}>{o.label}</option>)}
      </select>
    </div>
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

function getPlanLabel(guid) {
  return PLAN_META[guid?.toLowerCase()]?.label || guid
}
