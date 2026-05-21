import { useState, useEffect, useCallback, useMemo } from 'react'
import { formatBytes } from '../utils/format.js'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import InfoTooltip from './InfoTooltip.jsx'
import ScanProgress from './ui/ScanProgress.jsx'
import { getProcessInfo, getCategoryMeta } from '../utils/processLookup.js'
import { useAppMode } from '../contexts/AppModeContext.jsx'

const SCAN_STEPS = [
  { label: 'Lecture des processus actifs...', from: 0 },
  { label: "Mesure de l'utilisation CPU...", from: 20 },
  { label: "Mesure de l'utilisation RAM...", from: 40 },
  { label: "Analyse de l'activité disque...", from: 60 },
  { label: 'Identification des processus gourmands...', from: 80 },
]

export default function PerformanceTab({ addToast, onBadgeUpdate }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [scanReady, setScanReady] = useState(false)
  const [summary, setSummary] = useState('')
  const [killing, setKilling] = useState(null)
  const [togglingService, setTogglingService] = useState(null)
  const [view, setView] = useState('processes')
  const [filter, setFilter] = useState('')
  const [boosting, setBoosting] = useState(false)

  const scan = useCallback(async () => {
    setLoading(true)
    setScanReady(false)
    setSummary('')
    try {
      const result = await window.api.performanceScan()
      setData(result)
      const cpuLoad = result.cpuLoad || 0
      const ram = result.ram || {}
      const ramPct = ram.Total > 0 ? Math.round(((ram.Total - ram.Free) / ram.Total) * 100) : 0
      const issues = (cpuLoad >= 70 ? 1 : 0) + (ramPct >= 75 ? 1 : 0)
      onBadgeUpdate?.(issues)
      const procCount = Array.isArray(result.processes) ? result.processes.length : 0
      setSummary(`${procCount} processus analysés`)
      setScanReady(true)
    } catch (e) {
      addToast('Erreur scan performance: ' + e.message, 'error')
      setLoading(false)
    }
  }, [addToast, onBadgeUpdate])

  useEffect(() => { scan() }, [scan])

  const handleKill = async (proc) => {
    const info = getProcessInfo(proc.Name, '')
    if (info.category === 'system') {
      addToast(`⛔ "${proc.Name}" est un processus système — ne pas terminer !`, 'error')
      return
    }
    const ok = await window.api.confirm(
      'Terminer le processus',
      `Forcer l'arrêt de "${proc.Name}" (PID ${proc.Id}) ?\n\n${info.descriptionFR}\n\nLes données non sauvegardées seront perdues.`
    )
    if (!ok) return
    setKilling(proc.Id)
    try {
      await window.api.performanceKillProcess(proc.Id)
      addToast(`Processus "${proc.Name}" terminé`, 'success')
      scan()
    } catch (e) {
      addToast('Erreur: ' + e.message, 'error')
    } finally {
      setKilling(null)
    }
  }

  const handleSetManual = async (svc) => {
    const ok = await window.api.confirm('Service en démarrage Manuel',
      `Passer "${svc.DisplayName}" en démarrage Manuel ?\n\nLe service ne démarrera plus automatiquement avec Windows, mais restera accessible manuellement.`
    )
    if (!ok) return
    setTogglingService(svc.Name)
    try {
      await window.api.performanceSetServiceManual(svc.Name)
      addToast(`Service "${svc.DisplayName}" passé en Manuel`, 'success')
      scan()
    } catch (e) {
      addToast('Erreur: ' + e.message, 'error')
    } finally {
      setTogglingService(null)
    }
  }

  const handleBoostMode = async () => {
    const procs = data?.topProcesses || []
    const targets = procs.filter(p => {
      const info = getProcessInfo(p.Name, '')
      return info.category === 'unnecessary' || info.category === 'gaming'
    })
    const targetNames = targets.map(p => p.Name).join(', ') || 'aucun processus ciblé'
    const ok = await window.api.confirm(
      'Mode Boost',
      `Le Mode Boost va :\n• Terminer les processus inutiles (${targetNames})\n• Activer le plan d'alimentation Haute Performance\n• Désactiver temporairement les notifications\n\nConfirmer ?`
    )
    if (!ok) return
    setBoosting(true)
    try {
      const pids = targets.map(p => p.Id)
      await window.api.performanceBoost(pids)
      addToast(`Mode Boost activé — ${pids.length} processus terminé(s)`, 'success')
      scan()
    } catch (e) {
      addToast('Erreur boost: ' + e.message, 'error')
    } finally {
      setBoosting(false)
    }
  }

  const cpuLoad = data?.cpuLoad || 0
  const ram = data?.ram || {}
  const ramUsed = (ram.Total || 0) - (ram.Free || 0)
  const ramPct = ram.Total > 0 ? Math.round((ramUsed / ram.Total) * 100) : 0

  const tips = useMemo(() => {
    if (!data) return []
    const t = []
    if (cpuLoad >= 90) t.push({ level: 'critical', title: `CPU saturé à ${cpuLoad}%`, body: `Votre processeur est presque entièrement occupé. Identifiez le processus consommateur ci-dessous et terminez-le s'il n'est pas essentiel.` })
    else if (cpuLoad >= 70) t.push({ level: 'warning', title: `CPU chargé à ${cpuLoad}%`, body: `Usage élevé au repos — un programme en arrière-plan (mise à jour, antivirus, cryptominage) peut être en cause.` })
    else t.push({ level: 'good', title: `CPU normal à ${cpuLoad}%`, body: `Processeur au repos. Valeur normale en dessous de 30%.` })
    if (ramPct >= 90) t.push({ level: 'critical', title: `RAM saturée à ${ramPct}%`, body: `Windows manque de mémoire vive et utilise le disque comme mémoire de secours (10-100x plus lent). Fermez des applications.` })
    else if (ramPct >= 75) t.push({ level: 'warning', title: `RAM chargée à ${ramPct}%`, body: `${formatBytes(ram.Free || 0)} libres. Si le PC ralentit, fermez les applications inutiles.` })
    else t.push({ level: 'good', title: `RAM disponible : ${formatBytes(ram.Free || 0)}`, body: `${ramPct}% utilisé — bonne marge disponible.` })
    const autoCount = data.autoServices?.length || 0
    if (autoCount > 60) t.push({ level: 'info', title: `${autoCount} services démarrent automatiquement`, body: `Passer des services non essentiels en "Manuel" libère de la RAM. Ne modifiez que les services dont vous connaissez le rôle.` })
    return t
  }, [data, cpuLoad, ramPct, ram])

  const processes = (data?.topProcesses || []).filter(p => !filter || (p.Name || '').toLowerCase().includes(filter.toLowerCase()))
  const services = (data?.autoServices || []).filter(s => !filter || (s.DisplayName || s.Name || '').toLowerCase().includes(filter.toLowerCase()))

  const { mode } = useAppMode()

  if (mode === 'simple') {
    const topUnnecessary = (data?.topProcesses || [])
      .filter(p => { const info = getProcessInfo(p.Name, ''); return info.category === 'unnecessary' })
      .slice(0, 3)

    const cpuLabel = cpuLoad >= 80 ? 'Surchargé' : cpuLoad >= 50 ? 'Actif' : 'Calme'
    const cpuColor = cpuLoad >= 80 ? 'var(--danger)' : cpuLoad >= 50 ? 'var(--warning)' : 'var(--success)'
    const ramLabel = ramPct >= 80 ? 'Surchargé' : ramPct >= 50 ? 'Actif' : 'Calme'
    const ramColor = ramPct >= 80 ? 'var(--danger)' : ramPct >= 50 ? 'var(--warning)' : 'var(--success)'

    return (
      <TabLayout title="Performance" icon="⚡" onRefresh={scan} loading={loading}>
        <div style={{ maxWidth: 560 }}>
          {/* Simple gauges */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12, marginBottom: 24 }}>
            <SimpleGauge label="Processeur" pct={cpuLoad} statusLabel={cpuLabel} color={cpuColor} />
            <SimpleGauge label="Mémoire" pct={ramPct} statusLabel={ramLabel} color={ramColor} />
          </div>

          {/* Slow programs */}
          {topUnnecessary.length > 0 && (
            <div style={{ marginBottom: 24 }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Ce qui ralentit ton PC en ce moment</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {topUnnecessary.map((proc, i) => {
                  const info = getProcessInfo(proc.Name, '')
                  return (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10 }}>
                      <span style={{ fontSize: 20 }}>🐢</span>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: 14 }}>{info.name || proc.Name}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{info.descriptionFR || 'Programme en arrière-plan'}</div>
                      </div>
                      <button
                        onClick={() => handleKill(proc)}
                        disabled={killing === proc.Id}
                        style={{ padding: '6px 14px', background: 'var(--danger)', color: '#fff', borderRadius: 8, fontWeight: 600, fontSize: 13 }}
                      >
                        {killing === proc.Id ? '…' : 'Fermer'}
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Boost button */}
          <button
            onClick={handleBoostMode}
            disabled={boosting || !data}
            style={{ width: '100%', padding: '14px 24px', background: boosting ? 'var(--surface2)' : 'var(--accent)', color: boosting ? 'var(--text-muted)' : '#fff', borderRadius: 50, fontWeight: 700, fontSize: 16, boxShadow: boosting ? 'none' : '0 4px 18px rgba(31,166,160,0.3)' }}
          >
            {boosting ? '⏳ Optimisation…' : '⚡ Booster mon PC maintenant'}
          </button>
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Performance" icon="⚡" onRefresh={scan} loading={loading}>
      {loading && <ScanProgress steps={SCAN_STEPS} ready={scanReady} onDone={() => setLoading(false)} summary={summary} />}
      {!loading && <TipsPanel tips={tips} />}

      {/* CPU + RAM */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 16, flexWrap: 'wrap' }}>
        <GaugeCard label="CPU" pct={cpuLoad} color={cpuLoad > 90 ? 'var(--danger)' : cpuLoad > 70 ? 'var(--warning)' : 'var(--accent)'} value={`${cpuLoad}%`}
          tip="Charge actuelle du processeur. Au repos, moins de 10% est idéal. Au-dessus de 70% en permanence, vérifiez les processus." />
        <GaugeCard label="RAM" pct={ramPct} color={ramPct > 90 ? 'var(--danger)' : ramPct > 75 ? 'var(--warning)' : 'var(--success)'} value={`${formatBytes(ramUsed)} / ${formatBytes(ram.Total)}`}
          tip="Mémoire vive utilisée. Au-dessus de 85%, Windows utilise le fichier d'échange sur le disque, ce qui ralentit fortement le PC." />
        <button onClick={handleBoostMode} disabled={boosting || !data} style={{
          padding: '0 20px', background: boosting ? 'var(--surface2)' : 'var(--accent)',
          color: boosting ? 'var(--text-muted)' : '#fff', borderRadius: 'var(--radius-lg)', fontWeight: 700, fontSize: 13, border: 'none',
          minWidth: 140, cursor: boosting ? 'not-allowed' : 'pointer',
        }}>
          {boosting ? '⏳ En cours…' : '⚡ Mode Boost'}
        </button>
      </div>

      {/* Toggle + filter */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, alignItems: 'center', flexWrap: 'wrap' }}>
        <ViewToggle value={view} onChange={v => { setView(v); setFilter('') }} options={[
          { id: 'processes', label: `Processus (top ${data?.topProcesses?.length || 0})` },
          { id: 'services', label: `Services auto (${data?.autoServices?.length || 0})` },
        ]} />
        <InfoTooltip text={view === 'processes'
          ? 'Les 15 processus consommant le plus de temps CPU. La colonne CPU affiche le temps CPU cumulé depuis le démarrage (en secondes), pas un pourcentage instantané.'
          : 'Services configurés pour démarrer automatiquement avec Windows. Certains sont essentiels, d\'autres peuvent être passés en Manuel pour libérer de la RAM.'}
        />
        <input type="text" placeholder="Filtrer…" value={filter} onChange={e => setFilter(e.target.value)}
          style={{ flex: 1, minWidth: 160, padding: '7px 12px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', color: 'var(--text)', fontSize: 13, outline: 'none' }} />
      </div>

      {/* Processes */}
      {view === 'processes' && (
        <div style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)', overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
            <thead>
              <tr style={{ background: 'var(--surface2)', borderBottom: '1px solid var(--border)' }}>
                {['Processus', 'Statut', 'CPU', 'Mémoire', 'Action'].map(h => (
                  <th key={h} style={{ padding: '9px 12px', textAlign: 'left', fontWeight: 600, color: 'var(--text-dim)', fontSize: 11, textTransform: 'uppercase', letterSpacing: '0.05em' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {processes.length === 0 ? (
                <tr><td colSpan={5} style={{ padding: 20, textAlign: 'center', color: 'var(--text-dim)' }}>{loading ? 'Chargement…' : 'Aucun processus'}</td></tr>
              ) : processes.map((p, i) => {
                const info = getProcessInfo(p.Name, '')
                const meta = getCategoryMeta(info.category)
                const isSystem = info.category === 'system'
                return (
                  <tr key={p.Id || i} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '8px 12px' }}>
                      <div style={{ fontWeight: 500 }}>{p.Name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-dim)', marginTop: 1 }}>{info.descriptionFR?.slice(0, 70)}{info.descriptionFR?.length > 70 ? '…' : ''}</div>
                    </td>
                    <td style={{ padding: '8px 12px' }}>
                      <span style={{ fontSize: 11, fontWeight: 600, color: meta.color, background: meta.bg, padding: '2px 6px', borderRadius: 3 }}>
                        {meta.badge} {meta.label}
                      </span>
                    </td>
                    <td style={{ padding: '8px 12px' }}><CpuBar value={p.CPU} /></td>
                    <td style={{ padding: '8px 12px', color: 'var(--text-muted)' }}>{formatBytes(p.WorkingSet)}</td>
                    <td style={{ padding: '8px 12px' }}>
                      {isSystem ? (
                        <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>Système</span>
                      ) : (
                        <button onClick={() => handleKill(p)} disabled={killing === p.Id} style={{ padding: '4px 10px', background: 'transparent', border: '1px solid var(--danger)', color: 'var(--danger)', borderRadius: 4, fontSize: 11, fontWeight: 500 }}>
                          Terminer
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Services */}
      {view === 'services' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {services.length === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-dim)' }}>{loading ? 'Chargement…' : 'Aucun service'}</div>
          ) : services.slice(0, 100).map((s, i) => (
            <div key={s.Name || i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 14px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--success)', flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 500, fontSize: 13 }}>{s.DisplayName || s.Name}</div>
                <div style={{ fontSize: 11, color: 'var(--text-dim)', fontFamily: 'monospace' }}>{s.Name}</div>
              </div>
              <span style={{ fontSize: 11, color: 'var(--text-dim)', flexShrink: 0 }}>Automatique</span>
              <button onClick={() => handleSetManual(s)} disabled={togglingService === s.Name}
                style={{ padding: '5px 10px', background: 'transparent', border: '1px solid var(--warning)', color: 'var(--warning)', borderRadius: 4, fontSize: 11, fontWeight: 500, flexShrink: 0 }}>
                {togglingService === s.Name ? '…' : '→ Manuel'}
              </button>
            </div>
          ))}
          {services.length > 100 && <div style={{ padding: 8, textAlign: 'center', color: 'var(--text-dim)', fontSize: 12 }}>Limité à 100 — filtrez pour voir plus</div>}
        </div>
      )}
    </TabLayout>
  )
}

function GaugeCard({ label, pct, color, value, tip }) {
  return (
    <div style={{ flex: 1, minWidth: 180, background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)', padding: '14px 18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span style={{ fontWeight: 600, fontSize: 13 }}>{label}</span>
          {tip && <InfoTooltip text={tip} />}
        </div>
        <span style={{ fontSize: 13, color, fontWeight: 700 }}>{pct}%</span>
      </div>
      <div style={{ height: 8, background: 'var(--surface2)', borderRadius: 4, overflow: 'hidden', marginBottom: 8 }}>
        <div style={{ height: '100%', width: `${Math.min(pct, 100)}%`, background: color, borderRadius: 4, transition: 'width 0.4s' }} />
      </div>
      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{value}</div>
    </div>
  )
}

function CpuBar({ value }) {
  const v = Math.min(parseFloat(value) || 0, 9999)
  const pct = Math.min(v, 100)
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 80 }}>
      <div style={{ flex: 1, height: 4, background: 'var(--surface2)', borderRadius: 2, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: pct > 50 ? 'var(--warning)' : 'var(--accent)', borderRadius: 2 }} />
      </div>
      <span style={{ fontSize: 11, color: 'var(--text-dim)', minWidth: 36 }}>{v.toFixed(0)}s</span>
    </div>
  )
}

function SimpleGauge({ label, pct, statusLabel, color }) {
  return (
    <div style={{ background: 'var(--surface)', border: `1px solid ${color}44`, borderRadius: 12, padding: '16px 18px' }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 10 }}>{label}</div>
      <div style={{ height: 10, background: 'var(--surface2)', borderRadius: 5, overflow: 'hidden', marginBottom: 8 }}>
        <div style={{ height: '100%', width: `${Math.min(pct, 100)}%`, background: color, borderRadius: 5, transition: 'width 0.4s' }} />
      </div>
      <div style={{ fontSize: 16, fontWeight: 700, color }}>{statusLabel}</div>
    </div>
  )
}

function ViewToggle({ value, onChange, options }) {
  return (
    <div style={{ display: 'flex', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', overflow: 'hidden' }}>
      {options.map(o => (
        <button key={o.id} onClick={() => onChange(o.id)}
          style={{ padding: '7px 12px', background: value === o.id ? 'var(--surface2)' : 'transparent', color: value === o.id ? 'var(--text)' : 'var(--text-muted)', fontWeight: value === o.id ? 600 : 400, fontSize: 12, borderRight: '1px solid var(--border)' }}>
          {o.label}
        </button>
      ))}
    </div>
  )
}
