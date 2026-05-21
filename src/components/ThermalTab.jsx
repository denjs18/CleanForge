import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import { useAppMode } from '../contexts/AppModeContext.jsx'

const HISTORY_LENGTH = 60

function tempColor(t) {
  if (t == null) return 'var(--text-dim)'
  if (t >= 85) return 'var(--danger)'
  if (t >= 70) return 'var(--warning)'
  return 'var(--success)'
}

function TempGauge({ label, temp, unit = '°C' }) {
  const pct = temp != null ? Math.min(100, Math.max(0, (temp / 100) * 100)) : 0
  const color = tempColor(temp)
  return (
    <div style={{ background: 'var(--surface)', border: `1px solid var(--border)`, borderRadius: 'var(--radius)', padding: '14px 16px', minWidth: 160 }}>
      <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 8 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 700, color, marginBottom: 8, fontFamily: 'monospace' }}>
        {temp != null ? `${Math.round(temp)}${unit}` : '—'}
      </div>
      <div style={{ height: 6, background: 'var(--surface2)', borderRadius: 3, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: color, borderRadius: 3, transition: 'width 0.5s' }} />
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: 10, color: 'var(--text-dim)' }}>
        <span>0°C</span>
        <span style={{ color: 'var(--success)' }}>70°C</span>
        <span style={{ color: 'var(--danger)' }}>100°C</span>
      </div>
    </div>
  )
}

function ThermalGraph({ history, color, label }) {
  const width = 340
  const height = 80
  const max = 100
  const min = 20
  if (history.length < 2) return null

  const points = history.map((v, i) => {
    const x = (i / (HISTORY_LENGTH - 1)) * width
    const y = height - ((v - min) / (max - min)) * height
    return `${x},${Math.max(0, Math.min(height, y))}`
  }).join(' ')

  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '12px 14px' }}>
      <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 8 }}>{label} — 5 dernières minutes</div>
      <svg width={width} height={height} style={{ display: 'block', overflow: 'visible' }}>
        {[40, 60, 70, 85].map(t => {
          const y = height - ((t - min) / (max - min)) * height
          return (
            <g key={t}>
              <line x1={0} y1={y} x2={width} y2={y} stroke={t >= 85 ? '#ef4444' : t >= 70 ? '#f59e0b' : '#374151'} strokeDasharray="4,4" strokeWidth={0.8} />
              <text x={width + 3} y={y + 4} fontSize={9} fill={t >= 85 ? '#ef4444' : t >= 70 ? '#f59e0b' : 'var(--text-dim)'}>{t}°</text>
            </g>
          )
        })}
        <polyline points={points} fill="none" stroke={color} strokeWidth={1.5} />
        {history.length > 0 && (() => {
          const last = history[history.length - 1]
          const x = width
          const y = height - ((last - min) / (max - min)) * height
          return <circle cx={x} cy={Math.max(0, Math.min(height, y))} r={3} fill={color} />
        })()}
      </svg>
    </div>
  )
}

export default function ThermalTab({ addToast, onBadgeUpdate }) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [cpuHistory, setCpuHistory] = useState([])
  const [gpuHistory, setGpuHistory] = useState([])
  const alertFiredRef = useRef(false)
  const intervalRef = useRef(null)

  const scan = useCallback(async (isPolling = false) => {
    if (!isPolling) setLoading(true)
    try {
      const result = await window.api.thermalScan()
      setData(result)
      if (result.cpuTemp != null) {
        setCpuHistory(h => [...h.slice(-(HISTORY_LENGTH - 1)), result.cpuTemp])
      }
      if (result.gpuTemp != null) {
        setGpuHistory(h => [...h.slice(-(HISTORY_LENGTH - 1)), result.gpuTemp])
      }
      const maxTemp = Math.max(result.cpuTemp ?? 0, result.gpuTemp ?? 0)
      if (maxTemp >= 90 && !alertFiredRef.current) {
        alertFiredRef.current = true
        addToast(`⚠ Température critique : ${Math.round(maxTemp)}°C — vérifiez la ventilation`, 'error')
      } else if (maxTemp < 80) {
        alertFiredRef.current = false
      }
      onBadgeUpdate?.(maxTemp >= 85 ? 1 : 0)
    } catch (e) {
      if (!isPolling) addToast('Erreur surveillance thermique: ' + e.message, 'error')
    } finally {
      if (!isPolling) setLoading(false)
    }
  }, [addToast, onBadgeUpdate])

  useEffect(() => {
    scan()
    intervalRef.current = setInterval(() => scan(true), 5000)
    return () => clearInterval(intervalRef.current)
  }, [scan])

  const cpuTemp = data?.cpuTemp
  const gpuTemp = data?.gpuTemp
  const fans = Array.isArray(data?.fans) ? data.fans : []
  const limitedData = data?.limitedData ?? false

  const tips = useMemo(() => {
    const t = []
    if (limitedData) {
      t.push({
        level: 'info',
        title: 'Accès limité aux capteurs thermiques',
        body: 'Windows nécessite des droits administrateur pour lire la température CPU/GPU via WMI. Les données ci-dessous sont des zones ACPI qui peuvent représenter des limites de déclenchement plutôt que les températures réelles. Pour des lectures précises, utilisez HWiNFO64 ou LibreHardwareMonitor.',
      })
      return t
    }
    const max = Math.max(cpuTemp ?? 0, gpuTemp ?? 0)
    if (max >= 90) t.push({
      level: 'critical',
      title: `Température critique : ${Math.round(max)}°C`,
      body: 'Votre PC surchauffe dangereusement. Sauvegardez vos travaux et éteignez le PC pour éviter des dommages matériels. Nettoyez les ventilateurs et vérifiez la pâte thermique.',
    })
    else if (max >= 85) t.push({
      level: 'critical',
      title: `Température élevée : ${Math.round(max)}°C`,
      body: 'Température CPU/GPU très élevée. Vérifiez que les ventilateurs ne sont pas obstrués. Envisagez un nettoyage de la pâte thermique si le PC a plus de 3 ans.',
    })
    else if (max >= 70) t.push({
      level: 'warning',
      title: `Température à surveiller : ${Math.round(max)}°C`,
      body: 'La température est élevée mais normale sous charge. Si vous n\'êtes pas en train de jouer ou de faire du rendu 3D, vérifiez les processus en arrière-plan.',
    })
    else if (max > 0) t.push({
      level: 'good',
      title: `Températures normales`,
      body: `CPU et GPU sont à des températures saines. La ventilation fonctionne correctement.`,
    })
    else t.push({
      level: 'info',
      title: 'Données thermiques indisponibles',
      body: 'Les températures sont lues via WMI. Sur certains PC, les données peuvent être indisponibles sans logiciel tiers comme HWiNFO64 ou OpenHardwareMonitor.',
    })
    return t
  }, [cpuTemp, gpuTemp, limitedData])

  const { mode } = useAppMode()

  if (mode === 'simple') {
    const maxTemp = Math.max(cpuTemp ?? 0, gpuTemp ?? 0)
    const tempOk = maxTemp === 0 || maxTemp < 70
    const tempWarn = maxTemp >= 70 && maxTemp < 85
    const tempCrit = maxTemp >= 85
    return (
      <TabLayout title="Température" icon="🌡️" onRefresh={() => scan()} loading={loading}>
        <div style={{ maxWidth: 440 }}>
          {limitedData ? (
            <div style={{ padding: '14px 18px', background: 'rgba(76,139,245,0.08)', border: '1px solid rgba(76,139,245,0.25)', borderRadius: 12, fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6, marginBottom: 16 }}>
              <strong style={{ color: 'var(--info)' }}>Accès limité</strong> — Les capteurs de température nécessitent des droits administrateur sur ce PC. Pour voir les températures réelles, lance l'application en tant qu'administrateur ou utilise HWiNFO64.
            </div>
          ) : maxTemp === 0 ? (
            <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-dim)', fontSize: 14 }}>
              Données de température non disponibles sur ce PC
            </div>
          ) : (
            <>
              <div style={{ background: tempCrit ? 'rgba(239,68,68,0.1)' : tempWarn ? 'rgba(245,158,11,0.1)' : 'rgba(34,197,94,0.1)', border: `1px solid ${tempCrit ? 'var(--danger)' : tempWarn ? 'var(--warning)' : 'var(--success)'}`, borderRadius: 14, padding: 24, textAlign: 'center', marginBottom: 20 }}>
                <div style={{ fontSize: 52, marginBottom: 8 }}>{tempCrit ? '🔥' : tempWarn ? '♨️' : '❄️'}</div>
                <div style={{ fontSize: 32, fontWeight: 700, color: tempCrit ? 'var(--danger)' : tempWarn ? 'var(--warning)' : 'var(--success)', marginBottom: 8 }}>
                  {Math.round(maxTemp)}°C
                </div>
                <div style={{ fontSize: 14, color: 'var(--text-muted)' }}>
                  {tempCrit ? '⚠ Ton PC est en surchauffe — éteins-le et vérifie la ventilation' : tempWarn ? 'Température élevée — normale sous charge intense' : 'Température normale'}
                </div>
              </div>
              {cpuTemp != null && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, marginBottom: 8, color: 'var(--text-muted)' }}><span>Processeur</span><strong style={{ color: tempColor(cpuTemp) }}>{Math.round(cpuTemp)}°C</strong></div>}
              {gpuTemp != null && <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14, color: 'var(--text-muted)' }}><span>Carte graphique</span><strong style={{ color: tempColor(gpuTemp) }}>{Math.round(gpuTemp)}°C</strong></div>}
            </>
          )}
          <div style={{ marginTop: 16, fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.6, padding: '10px 14px', background: 'var(--surface)', borderRadius: 8 }}>
            💡 Mise à jour automatique toutes les 5 secondes
          </div>
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Thermique" icon="🌡️" onRefresh={() => scan()} loading={loading}>
      <TipsPanel tips={tips} />

      {/* Gauges */}
      <div style={{ marginBottom: 20 }}>
        <h3 style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
          Températures actuelles
        </h3>
        {limitedData ? (
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            {data.zones.map((z, i) => (
              <div key={i} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '14px 16px', minWidth: 160 }}>
                <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 8 }}>{z.InstanceName || `Zone ${i + 1}`}</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                  {z.TempCelsius != null ? `${Math.round(z.TempCelsius)}°C` : '—'}
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-dim)', marginTop: 4 }}>Zone ACPI — valeur indicative</div>
              </div>
            ))}
            {data.zones.length === 0 && (
              <div style={{ color: 'var(--text-dim)', fontSize: 13, padding: '12px 0' }}>Aucune donnée disponible</div>
            )}
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <TempGauge label="CPU" temp={cpuTemp} />
            <TempGauge label="GPU" temp={gpuTemp} />
            {fans.map((fan, i) => (
              <div key={i} style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '14px 16px', minWidth: 140 }}>
                <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 8 }}>{fan.name || `Ventilateur ${i + 1}`}</div>
                <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--accent)', fontFamily: 'monospace' }}>
                  {fan.rpm != null ? `${fan.rpm} rpm` : '—'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Graphs */}
      {cpuHistory.length >= 2 && (
        <div style={{ marginBottom: 20 }}>
          <h3 style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
            Historique
          </h3>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <ThermalGraph history={cpuHistory} color={tempColor(cpuTemp)} label="CPU" />
            {gpuHistory.length >= 2 && (
              <ThermalGraph history={gpuHistory} color={tempColor(gpuTemp)} label="GPU" />
            )}
          </div>
        </div>
      )}

      {/* Refresh info */}
      <div style={{ fontSize: 12, color: 'var(--text-dim)', textAlign: 'center', marginTop: 8 }}>
        Mise à jour automatique toutes les 5 secondes
      </div>
    </TabLayout>
  )
}
