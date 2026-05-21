import { useState, useEffect, useCallback, useRef } from 'react'
import { RefreshCw, FileText, Zap } from 'lucide-react'
import { formatBytes } from '../utils/format.js'
import { useAppMode } from '../contexts/AppModeContext.jsx'

const MODULE_INFO = {
  storage:     { label: 'Stockage',    icon: '💾', tab: 'storage' },
  drivers:     { label: 'Pilotes',     icon: '🔧', tab: 'drivers' },
  startup:     { label: 'Démarrage',   icon: '🚀', tab: 'startup' },
  performance: { label: 'Performance', icon: '⚡', tab: 'performance' },
  security:    { label: 'Sécurité',    icon: '🛡️', tab: 'security' },
}

function computeScore(data) {
  if (!data) return null
  let score = 100
  const issues = []

  const drives = Array.isArray(data.drives) ? data.drives : []
  drives.forEach(d => {
    const total = (d.Used || 0) + (d.Free || 0)
    const pct = total > 0 ? Math.round((d.Used / total) * 100) : 0
    if (pct >= 95) { score -= 20; issues.push({ level: 'critical', module: 'storage', title: `Disque ${d.Name}: presque plein (${pct}%)`, body: `Moins de 5% d'espace libre — Windows peut devenir instable.`, tab: 'storage' }) }
    else if (pct >= 85) { score -= 10; issues.push({ level: 'warning', module: 'storage', title: `Disque ${d.Name}: espace limité (${pct}%)`, body: `Libérez de l'espace pour maintenir les performances.`, tab: 'storage' }) }
  })

  if (data.unsignedDrivers > 0) { score -= 15; issues.push({ level: 'critical', module: 'drivers', title: `${data.unsignedDrivers} pilote(s) non signé(s)`, body: 'Risque de BSOD ou faille de sécurité.', tab: 'drivers' }) }

  if (data.startupCount > 20) { score -= 15; issues.push({ level: 'critical', module: 'startup', title: `${data.startupCount} programmes au démarrage`, body: 'Démarrage très lent — désactivez les programmes inutiles.', tab: 'startup' }) }
  else if (data.startupCount > 10) { score -= 8; issues.push({ level: 'warning', module: 'startup', title: `${data.startupCount} programmes au démarrage`, body: 'Peut ralentir le démarrage de 15-30s.', tab: 'startup' }) }

  if (data.cpu >= 90) { score -= 15; issues.push({ level: 'critical', module: 'performance', title: `CPU saturé (${data.cpu}%)`, body: 'Un processus monopolise votre CPU.', tab: 'performance' }) }
  else if (data.cpu >= 70) { score -= 8; issues.push({ level: 'warning', module: 'performance', title: `CPU chargé (${data.cpu}%)`, body: 'Vérifiez les processus en arrière-plan.', tab: 'performance' }) }

  const ram = data.ram || {}
  const ramPct = ram.Total > 0 ? Math.round(((ram.Total - ram.Free) / ram.Total) * 100) : 0
  if (ramPct >= 90) { score -= 15; issues.push({ level: 'critical', module: 'performance', title: `RAM saturée (${ramPct}%)`, body: 'Windows utilise le disque comme mémoire — très lent.', tab: 'performance' }) }
  else if (ramPct >= 80) { score -= 8; issues.push({ level: 'warning', module: 'performance', title: `RAM chargée (${ramPct}%)`, body: `${formatBytes(ram.Free)} libres — marge réduite.`, tab: 'performance' }) }

  if (data.pendingUpdates >= 10) { score -= 15; issues.push({ level: 'critical', module: 'security', title: `${data.pendingUpdates} mises à jour en attente`, body: 'Correctifs de sécurité non installés — risque élevé.', tab: 'system' }) }
  else if (data.pendingUpdates > 0) { score -= 5; issues.push({ level: 'warning', module: 'security', title: `${data.pendingUpdates} mise(s) à jour disponible(s)`, body: 'Mettez Windows à jour pour rester protégé.', tab: 'system' }) }

  const disks = Array.isArray(data.diskHealth) ? data.diskHealth : []
  disks.filter(d => d.HealthStatus !== 'Healthy').forEach(d => {
    score -= 20
    issues.push({ level: 'critical', module: 'storage', title: `Disque "${d.FriendlyName}" en mauvaise santé`, body: 'Sauvegardez vos données immédiatement !', tab: 'system' })
  })

  return { score: Math.max(0, score), issues: issues.sort((a, b) => (a.level === 'critical' ? -1 : 1)) }
}

function getScoreColor(score) {
  if (score >= 80) return 'var(--success)'
  if (score >= 60) return 'var(--warning)'
  return 'var(--danger)'
}

function getScoreLabel(score) {
  if (score >= 85) return 'Excellent'
  if (score >= 70) return 'Bon'
  if (score >= 50) return 'Moyen'
  return 'Critique'
}

function getModuleStatus(data, module) {
  if (!data) return 'unknown'
  if (module === 'storage') {
    const drives = Array.isArray(data.drives) ? data.drives : []
    const worst = Math.max(...drives.map(d => { const t = (d.Used||0)+(d.Free||0); return t > 0 ? (d.Used/t)*100 : 0 }), 0)
    if (worst >= 90) return 'critical'
    if (worst >= 75) return 'warning'
    return 'good'
  }
  if (module === 'drivers') return data.unsignedDrivers > 0 ? 'critical' : 'good'
  if (module === 'startup') { if (data.startupCount > 20) return 'critical'; if (data.startupCount > 10) return 'warning'; return 'good' }
  if (module === 'performance') {
    const ram = data.ram || {}
    const rp = ram.Total > 0 ? ((ram.Total - ram.Free) / ram.Total) * 100 : 0
    if (data.cpu >= 90 || rp >= 90) return 'critical'
    if (data.cpu >= 70 || rp >= 75) return 'warning'
    return 'good'
  }
  if (module === 'security') { if (data.pendingUpdates >= 10) return 'critical'; if (data.pendingUpdates > 0) return 'warning'; return 'good' }
  return 'good'
}

const STATUS_STYLE = {
  good:     { color: 'var(--success)', bg: 'rgba(63,174,106,0.08)',  border: 'rgba(63,174,106,0.2)',  label: 'Bon état' },
  warning:  { color: 'var(--warning)', bg: 'rgba(242,185,75,0.1)',   border: 'rgba(242,185,75,0.25)', label: 'À vérifier' },
  critical: { color: 'var(--danger)',  bg: 'rgba(231,111,111,0.08)', border: 'rgba(231,111,111,0.25)',label: 'Action requise' },
  unknown:  { color: 'var(--text-dim)', bg: 'var(--surface2)',        border: 'var(--border)',          label: 'En attente' },
}

const ISSUE_COLORS = {
  critical: { bg: 'rgba(231,111,111,0.07)', border: 'rgba(231,111,111,0.3)' },
  warning:  { bg: 'rgba(242,185,75,0.07)',  border: 'rgba(242,185,75,0.3)'  },
}

export default function DashboardTab({ addToast, onNavigate }) {
  const [data, setData] = useState(null)
  const [result, setResult] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(false)
  const [scanReady, setScanReady] = useState(false)
  const [exporting, setExporting] = useState(false)

  const handleExportPdf = useCallback(async () => {
    setExporting(true)
    try {
      const res = await window.api.exportPdf()
      if (res?.cancelled) return
      addToast(`Rapport exporté`, 'success')
    } catch (e) {
      addToast('Erreur export PDF: ' + e.message, 'error')
    } finally {
      setExporting(false)
    }
  }, [addToast])

  const loadHistory = useCallback(async () => {
    try { setHistory(await window.api.dashboardGetHistory()) } catch {}
  }, [])

  useEffect(() => { loadHistory() }, [loadHistory])

  const scan = useCallback(async () => {
    setLoading(true)
    setScanReady(false)
    try {
      const raw = await window.api.dashboardScan()
      const computed = computeScore(raw)
      setData(raw)
      setResult(computed)
      const entry = {
        date: new Date().toISOString(),
        score: computed.score,
        issues: computed.issues.map(i => ({ level: i.level, title: i.title })),
      }
      await window.api.dashboardSaveScan(entry)
      await loadHistory()
      setScanReady(true)
    } catch (e) {
      addToast('Erreur scan tableau de bord: ' + e.message, 'error')
      setLoading(false)
    }
  }, [addToast, loadHistory])

  useEffect(() => { scan() }, [scan])

  const { mode } = useAppMode()
  const score = result?.score ?? null
  const issues = result?.issues ?? []
  const lastScan = history[0]?.date ? new Date(history[0].date) : null

  if (mode === 'simple') {
    return <SimpleDashboard score={score} data={data} issues={issues} loading={loading} onScan={scan} onNavigate={onNavigate} addToast={addToast} />
  }

  const scoreColor = score !== null ? getScoreColor(score) : 'var(--text-dim)'

  return (
    <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Header */}
      <header style={{
        padding: '18px 28px', borderBottom: '1px solid var(--border)',
        background: 'var(--surface)', flexShrink: 0,
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        boxShadow: '0 1px 4px rgba(29,39,54,0.04)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)' }}>Tableau de bord</h2>
          {loading && <Spinner />}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {lastScan && (
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }}>
              Dernier scan : {lastScan.toLocaleString('fr-FR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
            </span>
          )}
          <button
            onClick={handleExportPdf}
            disabled={exporting || !result}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '7px 14px', background: 'var(--surface2)',
              border: '1px solid var(--border)', color: 'var(--text-muted)',
              borderRadius: 'var(--radius)', fontSize: 13, fontWeight: 500,
            }}
          >
            <FileText size={13} strokeWidth={2} />
            {exporting ? 'Export…' : 'PDF'}
          </button>
          <button
            onClick={scan}
            disabled={loading}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '7px 16px', background: loading ? 'var(--surface2)' : 'var(--accent)',
              color: loading ? 'var(--text-muted)' : '#fff',
              borderRadius: 'var(--radius)', fontSize: 13, fontWeight: 600,
            }}
          >
            <RefreshCw size={13} strokeWidth={2} style={{ animation: loading ? 'spin 0.8s linear infinite' : 'none' }} />
            {loading ? 'Analyse…' : 'Scanner'}
          </button>
        </div>
      </header>

      <div style={{ flex: 1, overflow: 'auto', padding: '28px', background: 'var(--bg)' }}>
        {loading && (
          <DashboardProgress ready={scanReady} onDone={() => setLoading(false)} />
        )}
        {!loading && <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20, maxWidth: 920 }}>

          {/* Hero — Score */}
          <div style={{
            background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)', padding: 28,
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10,
            boxShadow: 'var(--shadow-card)',
          }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              Score de santé
            </div>
            <ScoreGauge score={score} color={scoreColor} />
            <div style={{ fontSize: 22, fontWeight: 700, color: scoreColor, transition: 'color 0.3s' }}>
              {score !== null ? getScoreLabel(score) : '—'}
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-muted)', textAlign: 'center', lineHeight: 1.5 }}>
              {score !== null
                ? `${issues.filter(i => i.level === 'critical').length} problème(s) critique(s) · ${issues.filter(i => i.level === 'warning').length} avertissement(s)`
                : 'Cliquez sur Scanner pour analyser'}
            </div>
            <button
              onClick={scan}
              disabled={loading}
              style={{
                display: 'flex', alignItems: 'center', gap: 7,
                marginTop: 4, padding: '10px 22px',
                background: loading ? 'var(--surface2)' : 'var(--accent)',
                color: loading ? 'var(--text-muted)' : '#fff',
                borderRadius: 'var(--radius)', fontWeight: 600, fontSize: 14,
                boxShadow: loading ? 'none' : '0 4px 14px rgba(31,166,160,0.3)',
              }}
            >
              <RefreshCw size={14} strokeWidth={2} style={{ animation: loading ? 'spin 0.8s linear infinite' : 'none' }} />
              {loading ? 'Analyse en cours…' : 'Scanner maintenant'}
            </button>
          </div>

          {/* Module status */}
          <div style={{
            background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)', padding: 24,
            boxShadow: 'var(--shadow-card)',
          }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 16 }}>
              État des modules
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {Object.entries(MODULE_INFO).map(([key, info]) => {
                const status = getModuleStatus(data, key)
                const s = STATUS_STYLE[status]
                return (
                  <button key={key} onClick={() => onNavigate(info.tab)} style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    padding: '9px 12px', background: s.bg,
                    border: `1px solid ${s.border}`, borderRadius: 'var(--radius)',
                    textAlign: 'left', transition: 'all 0.15s',
                  }}>
                    <span style={{ fontSize: 16 }}>{info.icon}</span>
                    <span style={{ flex: 1, fontWeight: 500, fontSize: 13, color: 'var(--text)' }}>{info.label}</span>
                    <span style={{ fontSize: 12, fontWeight: 600, color: s.color }}>{s.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Issues */}
          <div style={{
            gridColumn: '1 / -1', background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)', padding: 24, boxShadow: 'var(--shadow-card)',
          }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 14 }}>
              {issues.length > 0 ? `Points à corriger (${Math.min(issues.length, 5)} affichés)` : 'Points à corriger'}
            </div>
            {issues.length === 0 ? (
              <div style={{ padding: '16px 0', textAlign: 'center', color: 'var(--text-dim)', fontSize: 13 }}>
                {data ? '✅ Aucun problème détecté — votre PC est en bonne santé !' : 'Lancez un scan pour analyser votre PC.'}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {issues.slice(0, 5).map((issue, i) => {
                  const c = ISSUE_COLORS[issue.level] || ISSUE_COLORS.warning
                  const dot = issue.level === 'critical' ? 'var(--danger)' : 'var(--warning)'
                  return (
                    <div key={i} style={{
                      display: 'flex', gap: 12, padding: '12px 14px',
                      background: c.bg, border: `1px solid ${c.border}`,
                      borderRadius: 'var(--radius)', alignItems: 'flex-start',
                    }}>
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: dot, flexShrink: 0, marginTop: 4 }} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 2, color: 'var(--text)' }}>{issue.title}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{issue.body}</div>
                      </div>
                      <button
                        onClick={() => onNavigate(issue.tab)}
                        style={{
                          padding: '5px 12px', background: 'var(--accent)', color: '#fff',
                          borderRadius: 8, fontSize: 12, fontWeight: 600, flexShrink: 0,
                        }}
                      >
                        Voir →
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* History */}
          <div style={{
            gridColumn: '1 / -1', background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)', padding: 24, boxShadow: 'var(--shadow-card)',
          }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 14 }}>
              Historique des scans
            </div>
            {history.length === 0 ? (
              <div style={{ color: 'var(--text-dim)', fontSize: 13 }}>Aucun scan enregistré.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {history.slice(0, 8).map((h, i) => {
                  const c = getScoreColor(h.score)
                  const d = new Date(h.date)
                  return (
                    <div key={i} style={{
                      display: 'flex', alignItems: 'center', gap: 14, padding: '9px 12px',
                      background: 'var(--surface2)', borderRadius: 'var(--radius)',
                    }}>
                      <div style={{
                        width: 40, height: 40, borderRadius: '50%', border: `2.5px solid ${c}`,
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        fontWeight: 700, fontSize: 13, color: c, flexShrink: 0,
                      }}>{h.score}</div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{getScoreLabel(h.score)}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                          {d.toLocaleDateString('fr-FR')} à {d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--text-dim)' }}>
                        {h.issues?.filter(x => x.level === 'critical').length || 0} critique(s)
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>}
      </div>
    </div>
  )
}

// ─── DASHBOARD PROGRESS ───────────────────────────────────────────────────

const DASHBOARD_MODULES = [
  { key: 'disques',       label: 'Disques & partitions',   speed: 1.4 },
  { key: 'ram',           label: 'Mémoire vive',            speed: 1.8 },
  { key: 'cpu',           label: 'Processeur',              speed: 2.0 },
  { key: 'démarrage',     label: 'Programmes au démarrage', speed: 1.1 },
  { key: 'pilotes',       label: 'Pilotes non signés',      speed: 0.9 },
  { key: 'mises à jour',  label: 'Mises à jour Windows',    speed: 0.7 },
]

function DashboardProgress({ ready, onDone }) {
  const [globalPct, setGlobalPct] = useState(0)
  const [modPcts, setModPcts] = useState(() => Object.fromEntries(DASHBOARD_MODULES.map(m => [m.key, 0])))
  const [completing, setCompleting] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const doneRef = useRef(false)

  useEffect(() => {
    const t = setInterval(() => setElapsed(s => s + 1), 1000)
    return () => clearInterval(t)
  }, [])

  useEffect(() => {
    if (doneRef.current) return
    if (ready) {
      doneRef.current = true
      setCompleting(true)
      setGlobalPct(100)
      setModPcts(Object.fromEntries(DASHBOARD_MODULES.map(m => [m.key, 100])))
      const t = setTimeout(() => onDone?.(), 1000)
      return () => clearTimeout(t)
    }
    if (globalPct >= 90) return

    const t = setTimeout(() => {
      setGlobalPct(p => p + 1)
      setModPcts(prev => {
        const next = { ...prev }
        DASHBOARD_MODULES.forEach(m => {
          const cap = Math.min(90, Math.round(globalPct * m.speed))
          if (prev[m.key] < cap) next[m.key] = Math.min(cap, prev[m.key] + 1)
        })
        return next
      })
    }, 55 + Math.random() * 45)
    return () => clearTimeout(t)
  }, [globalPct, ready, onDone])

  const barColor = completing ? 'var(--success)' : 'var(--accent)'

  return (
    <div style={{
      padding: '22px 26px', background: 'var(--surface)', border: '1px solid var(--border)',
      borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-card)', maxWidth: 920,
      animation: 'fadeUp 0.2s ease-out both',
    }}>
      {/* Global bar */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 6 }}>
        <div style={{ flex: 1, height: 8, background: 'var(--surface2)', borderRadius: 4, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${globalPct}%`, background: barColor, borderRadius: 4, transition: 'width 0.15s ease, background 0.35s ease' }} />
        </div>
        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)', minWidth: 38, textAlign: 'right' }}>{globalPct}%</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 18 }}>
        <span style={{ fontSize: 13, color: completing ? 'var(--success)' : 'var(--text-muted)', fontStyle: 'italic', transition: 'color 0.3s' }}>
          {completing ? '✓ Analyse terminée' : 'Analyse de votre PC en cours…'}
        </span>
        <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{elapsed}s</span>
      </div>

      {/* Module list */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 20px' }}>
        {DASHBOARD_MODULES.map(m => {
          const p = modPcts[m.key]
          const done = p >= 90 || completing
          return (
            <div key={m.key} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 13, width: 14, textAlign: 'center', flexShrink: 0 }}>
                {done ? '✅' : p > 0 ? '🔄' : '⏳'}
              </span>
              <span style={{ flex: 1, fontSize: 12, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.label}</span>
              <div style={{ width: 60, height: 4, background: 'var(--surface2)', borderRadius: 2, overflow: 'hidden', flexShrink: 0 }}>
                <div style={{ height: '100%', width: `${completing ? 100 : p}%`, background: done ? 'var(--success)' : 'var(--accent)', borderRadius: 2, transition: 'width 0.2s ease' }} />
              </div>
              <span style={{ fontSize: 11, color: 'var(--text-dim)', width: 28, textAlign: 'right', flexShrink: 0 }}>{completing ? 100 : p}%</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function ScoreGauge({ score, color }) {
  const s = score ?? 0
  const r = 60
  const circ = 2 * Math.PI * r
  const offset = circ - (s / 100) * circ
  return (
    <svg width={148} height={148} viewBox="0 0 148 148">
      <circle cx={74} cy={74} r={r} fill="none" stroke="var(--border)" strokeWidth={6} />
      <circle
        cx={74} cy={74} r={r} fill="none" stroke={color} strokeWidth={6}
        strokeDasharray={circ} strokeDashoffset={offset}
        strokeLinecap="round"
        style={{ transformOrigin: '74px 74px', transform: 'rotate(-90deg)', transition: 'stroke-dashoffset 0.8s ease, stroke 0.3s ease' }}
      />
      <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle" fill={color} fontSize={30} fontWeight={700} fontFamily="inherit" style={{ transition: 'fill 0.3s' }}>
        {score !== null ? score : '—'}
      </text>
    </svg>
  )
}

function Spinner() {
  return (
    <span style={{ display: 'inline-block', width: 15, height: 15, border: '2px solid var(--border)', borderTop: '2px solid var(--accent)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
  )
}

// ─── MODE SIMPLIFIÉ ────────────────────────────��───────────────────────────

function SimpleDashboard({ score, data, issues, loading, onScan, onNavigate, addToast }) {
  const [optimizing, setOptimizing] = useState(false)

  const statusInfo = score === null
    ? { icon: '⏳', label: 'Analyse en cours…',                    color: 'var(--text-dim)', bg: 'var(--surface2)' }
    : score > 75
    ? { icon: '🟢', label: 'Ton PC est en bonne santé',            color: 'var(--success)',  bg: 'rgba(63,174,106,0.08)' }
    : score >= 50
    ? { icon: '🟠', label: 'Quelques points méritent ton attention', color: 'var(--warning)',  bg: 'rgba(242,185,75,0.08)' }
    : { icon: '🔴', label: "Ton PC a besoin d'entretien",           color: 'var(--danger)',   bg: 'rgba(231,111,111,0.08)' }

  const drives = data?.drives || []
  const biggestDrive = [...drives].sort((a, b) => (b.Used + b.Free) - (a.Used + a.Free))[0]
  const driveUsedPct = biggestDrive ? Math.round((biggestDrive.Used / (biggestDrive.Used + biggestDrive.Free)) * 100) : 0
  const storageStatus = driveUsedPct >= 90
    ? { label: 'Plein', color: 'var(--danger)' }
    : driveUsedPct >= 75
    ? { label: 'Bientôt plein', color: 'var(--warning)' }
    : { label: 'De la place', color: 'var(--success)' }

  const cpuLoad = data?.cpu ?? 0
  const ram = data?.ram || {}
  const ramPct = ram.Total > 0 ? Math.round(((ram.Total - ram.Free) / ram.Total) * 100) : 0
  const maxPerf = Math.max(cpuLoad, ramPct)
  const perfStatus = maxPerf >= 85
    ? { label: 'Lent', color: 'var(--danger)' }
    : maxPerf >= 65
    ? { label: 'Un peu lent', color: 'var(--warning)' }
    : { label: 'Rapide', color: 'var(--success)' }

  const pendingUpdates = data?.pendingUpdates ?? 0
  const unsignedDrivers = data?.unsignedDrivers ?? 0
  const securityStatus = (pendingUpdates > 5 || unsignedDrivers > 0)
    ? { label: 'Attention', color: 'var(--danger)' }
    : pendingUpdates > 0
    ? { label: 'À vérifier', color: 'var(--warning)' }
    : { label: 'Protégé', color: 'var(--success)' }

  const handleOptimize = async () => {
    const ok = await window.api.confirm('Optimiser mon PC', 'Cette action va nettoyer les fichiers inutiles et fermer les programmes en arrière-plan. Ça prend environ 30 secondes.')
    if (!ok) return
    setOptimizing(true)
    try {
      await window.api.storageCleanTemps(['%TEMP%', '%LOCALAPPDATA%\\Temp', 'C:\\Windows\\Temp']).catch(() => {})
      await window.api.performanceBoost([]).catch(() => {})
      addToast('Ton PC a été optimisé !', 'success')
      onScan()
    } catch (e) {
      addToast('Erreur: ' + e.message, 'error')
    } finally {
      setOptimizing(false)
    }
  }

  const simpleTips = []
  if (data) {
    if (driveUsedPct >= 70) simpleTips.push({ icon: '💾', text: `Libère de l'espace disque`, action: 'Nettoyer', tab: 'storage' })
    if ((data.startupCount ?? 0) > 8) simpleTips.push({ icon: '🚀', text: `${data.startupCount} logiciels ralentissent le démarrage`, action: 'Corriger', tab: 'startup' })
    if (pendingUpdates > 0) simpleTips.push({ icon: '🔒', text: `${pendingUpdates} mise(s) à jour de sécurité`, action: 'Mettre à jour', tab: 'system' })
  }

  return (
    <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <header style={{ padding: '18px 28px', borderBottom: '1px solid var(--border)', background: 'var(--surface)', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 1px 4px rgba(29,39,54,0.04)' }}>
        <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)' }}>Mon PC</h2>
        <button onClick={onScan} disabled={loading} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '7px 16px', background: loading ? 'var(--surface2)' : 'var(--accent)', color: loading ? 'var(--text-muted)' : '#fff', borderRadius: 'var(--radius)', fontSize: 13, fontWeight: 600 }}>
          <RefreshCw size={13} strokeWidth={2} style={{ animation: loading ? 'spin 0.8s linear infinite' : 'none' }} />
          {loading ? 'Analyse…' : 'Analyser'}
        </button>
      </header>

      <div style={{ flex: 1, overflow: 'auto', padding: '28px 32px', maxWidth: 700, width: '100%', margin: '0 auto', background: 'var(--bg)' }}>
        {/* Status hero */}
        <div style={{ textAlign: 'center', padding: '32px 20px', marginBottom: 24, background: statusInfo.bg, border: `1px solid ${statusInfo.color}33`, borderRadius: 20, transition: 'all 0.4s' }}>
          <div style={{ fontSize: 56, marginBottom: 12 }}>{statusInfo.icon}</div>
          <div style={{ fontSize: 20, fontWeight: 700, color: statusInfo.color, marginBottom: 20 }}>{statusInfo.label}</div>
          <button
            onClick={handleOptimize}
            disabled={optimizing || loading}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, margin: '0 auto', padding: '13px 32px', background: optimizing ? 'var(--surface2)' : 'var(--accent)', color: optimizing ? 'var(--text-muted)' : '#fff', borderRadius: 50, fontWeight: 700, fontSize: 16, boxShadow: optimizing ? 'none' : '0 4px 18px rgba(31,166,160,0.3)' }}
          >
            <Zap size={18} strokeWidth={2.5} />
            {optimizing ? 'Optimisation…' : 'Optimiser mon PC'}
          </button>
        </div>

        {/* 3 tiles */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 24 }}>
          <SimpleTile icon="⚡" label="Performance" status={perfStatus} onClick={() => onNavigate('performance')} />
          <SimpleTile icon="💾" label="Stockage" status={storageStatus} onClick={() => onNavigate('storage')} />
          <SimpleTile icon="🛡️" label="Sécurité" status={securityStatus} onClick={() => onNavigate('security')} />
        </div>

        {/* Tips */}
        {simpleTips.length > 0 && (
          <div>
            <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 12, color: 'var(--text)' }}>Ce que je te conseille</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {simpleTips.map((tip, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, boxShadow: 'var(--shadow-card)' }}>
                  <span style={{ fontSize: 22 }}>{tip.icon}</span>
                  <span style={{ flex: 1, fontSize: 14, color: 'var(--text-muted)' }}>{tip.text}</span>
                  <button onClick={() => onNavigate(tip.tab)} style={{ padding: '7px 16px', background: 'var(--accent)', color: '#fff', borderRadius: 10, fontWeight: 600, fontSize: 13, flexShrink: 0 }}>
                    {tip.action}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
        {!data && !loading && (
          <div style={{ textAlign: 'center', color: 'var(--text-dim)', fontSize: 14, marginTop: 16 }}>
            Clique sur "Analyser" pour voir l'état de ton PC
          </div>
        )}
      </div>
    </div>
  )
}

function SimpleTile({ icon, label, status, onClick }) {
  return (
    <button onClick={onClick} style={{ padding: '18px 12px', background: 'var(--surface)', border: `1px solid ${status.color}44`, borderRadius: 14, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, transition: 'all 0.15s', boxShadow: 'var(--shadow-card)' }}>
      <span style={{ fontSize: 26 }}>{icon}</span>
      <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 500 }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 700, color: status.color }}>{status.label}</span>
    </button>
  )
}
