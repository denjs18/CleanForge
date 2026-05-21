import { useState, useEffect, useCallback, useMemo } from 'react'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import { useAppMode } from '../contexts/AppModeContext.jsx'

const TASK_TYPES = [
  { id: 'clean-temps', label: 'Nettoyage fichiers temporaires', icon: '🧹' },
  { id: 'full-scan', label: 'Scan complet + score de santé', icon: '🔍' },
]
const FREQ_OPTIONS = [
  { id: 'daily', label: 'Quotidien' },
  { id: 'weekly', label: 'Hebdomadaire' },
  { id: 'monthly', label: 'Mensuel' },
]
const HOURS = Array.from({ length: 24 }, (_, i) => ({ v: i, label: `${String(i).padStart(2, '0')}:00` }))

const DEFAULT_TASK = { type: 'clean-temps', freq: 'weekly', hour: 2, enabled: true }

export default function SchedulerTab({ addToast, onBadgeUpdate }) {
  const [tasks, setTasks] = useState([])
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState(DEFAULT_TASK)
  const [running, setRunning] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const result = await window.api.schedulerGet()
      setTasks(result.tasks || [])
      setHistory(result.history || [])
      onBadgeUpdate?.(0)
    } catch (e) {
      addToast('Erreur chargement planificateur: ' + e.message, 'error')
    } finally {
      setLoading(false)
    }
  }, [addToast, onBadgeUpdate])

  useEffect(() => { load() }, [load])

  const handleAddTask = async () => {
    setSaving(true)
    try {
      const newTask = { ...form, id: `task-${Date.now()}`, created: new Date().toISOString() }
      const updated = [...tasks, newTask]
      await window.api.schedulerSave(updated)
      setTasks(updated)
      setShowForm(false)
      setForm(DEFAULT_TASK)
      addToast('Tâche planifiée', 'success')
    } catch (e) {
      addToast('Erreur: ' + e.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteTask = async (task) => {
    const ok = await window.api.confirm('Supprimer la tâche', `Supprimer la tâche "${getTaskLabel(task.type)}" ?`)
    if (!ok) return
    try {
      await window.api.schedulerDelete(task.id)
      const updated = tasks.filter(t => t.id !== task.id)
      await window.api.schedulerSave(updated)
      setTasks(updated)
      addToast('Tâche supprimée', 'info')
    } catch (e) {
      addToast('Erreur: ' + e.message, 'error')
    }
  }

  const handleToggle = async (task) => {
    const updated = tasks.map(t => t.id === task.id ? { ...t, enabled: !t.enabled } : t)
    try {
      await window.api.schedulerSave(updated)
      setTasks(updated)
    } catch (e) {
      addToast('Erreur: ' + e.message, 'error')
    }
  }

  const handleRun = async (task) => {
    setRunning(task.id)
    try {
      await window.api.schedulerRunTask(task)
      addToast(`Tâche "${getTaskLabel(task.type)}" exécutée`, 'success')
      load()
    } catch (e) {
      addToast('Erreur exécution: ' + e.message, 'error')
    } finally {
      setRunning(null)
    }
  }

  const tips = useMemo(() => [{
    level: 'info',
    title: 'Planificateur automatique',
    body: 'Programmez des tâches récurrentes via le Planificateur de tâches Windows. Les tâches s\'exécutent même quand Win Cleaner est fermé et vous notifient via Windows.',
  }], [])

  const { mode } = useAppMode()

  if (mode === 'simple') {
    const QUICK_TASKS = [
      { type: 'clean-temps', icon: '🧹', label: 'Nettoyer les fichiers inutiles', desc: 'Supprime les fichiers temporaires automatiquement', freq: 'weekly', hour: 3 },
      { type: 'full-scan', icon: '🔍', label: 'Analyser mon PC', desc: 'Lance un bilan complet de santé hebdomadaire', freq: 'weekly', hour: 9 },
    ]
    const activeTypes = tasks.map(t => t.type)
    return (
      <TabLayout title="Tâches automatiques" icon="⏰" onRefresh={load} loading={loading}>
        <div style={{ maxWidth: 520 }}>
          <div style={{ fontSize: 14, color: 'var(--text-muted)', marginBottom: 20, lineHeight: 1.6 }}>
            Active des tâches automatiques pour que ton PC reste propre sans que tu aies à y penser.
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {QUICK_TASKS.map(qt => {
              const isActive = activeTypes.includes(qt.type)
              return (
                <div key={qt.type} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 18px', background: isActive ? 'rgba(34,197,94,0.08)' : 'var(--surface)', border: `1px solid ${isActive ? 'var(--success)' : 'var(--border)'}`, borderRadius: 12 }}>
                  <span style={{ fontSize: 28 }}>{qt.icon}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 2 }}>{qt.label}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{isActive ? '✅ Activée · Chaque semaine' : qt.desc}</div>
                  </div>
                  <button
                    onClick={async () => {
                      if (isActive) {
                        const t = tasks.find(t2 => t2.type === qt.type)
                        if (t) await handleDeleteTask(t)
                      } else {
                        const newTask = { ...qt, id: `task-${Date.now()}`, enabled: true, created: new Date().toISOString() }
                        const updated = [...tasks, newTask]
                        await window.api.schedulerSave(updated)
                        addToast(`"${qt.label}" activée`, 'success')
                        load()
                      }
                    }}
                    style={{ padding: '8px 16px', background: isActive ? 'var(--danger)' : 'var(--success)', color: '#fff', borderRadius: 8, fontWeight: 600, fontSize: 13, flexShrink: 0 }}
                  >
                    {isActive ? 'Désactiver' : 'Activer'}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Planificateur" icon="⏰" onRefresh={load} loading={loading}>
      <TipsPanel tips={tips} />

      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
        <button
          onClick={() => setShowForm(!showForm)}
          style={{ padding: '8px 16px', background: 'var(--accent)', color: '#fff', borderRadius: 'var(--radius)', fontWeight: 600, fontSize: 13 }}
        >
          {showForm ? '✕ Annuler' : '+ Nouvelle tâche'}
        </button>
      </div>

      {/* Form */}
      {showForm && (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--accent)', borderRadius: 'var(--radius-lg)', padding: 16, marginBottom: 16 }}>
          <h3 style={{ fontSize: 13, fontWeight: 600, marginBottom: 14 }}>Nouvelle tâche planifiée</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 12, marginBottom: 14 }}>
            <div>
              <label style={{ fontSize: 11, color: 'var(--text-dim)', display: 'block', marginBottom: 4 }}>TYPE DE TÂCHE</label>
              <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                style={{ width: '100%', padding: '7px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', color: 'var(--text)', fontSize: 12 }}>
                {TASK_TYPES.map(t => <option key={t.id} value={t.id}>{t.icon} {t.label}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 11, color: 'var(--text-dim)', display: 'block', marginBottom: 4 }}>FRÉQUENCE</label>
              <select value={form.freq} onChange={e => setForm(f => ({ ...f, freq: e.target.value }))}
                style={{ width: '100%', padding: '7px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', color: 'var(--text)', fontSize: 12 }}>
                {FREQ_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
              </select>
            </div>
            <div>
              <label style={{ fontSize: 11, color: 'var(--text-dim)', display: 'block', marginBottom: 4 }}>HEURE D'EXÉCUTION</label>
              <select value={form.hour} onChange={e => setForm(f => ({ ...f, hour: parseInt(e.target.value) }))}
                style={{ width: '100%', padding: '7px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', color: 'var(--text)', fontSize: 12 }}>
                {HOURS.map(h => <option key={h.v} value={h.v}>{h.label}</option>)}
              </select>
            </div>
          </div>
          <button
            onClick={handleAddTask}
            disabled={saving}
            style={{ padding: '8px 20px', background: 'var(--success)', color: '#fff', borderRadius: 'var(--radius)', fontWeight: 600, fontSize: 13 }}
          >
            {saving ? 'Enregistrement…' : '✓ Créer la tâche'}
          </button>
        </div>
      )}

      {/* Task list */}
      <Section title={`Tâches planifiées (${tasks.length})`}>
        {tasks.length === 0 ? (
          <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-dim)', fontSize: 13, background: 'var(--surface)', borderRadius: 'var(--radius)', border: '1px solid var(--border)' }}>
            Aucune tâche planifiée. Créez votre première tâche automatique.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {tasks.map(task => {
              const meta = TASK_TYPES.find(t => t.id === task.type)
              const freqLabel = FREQ_OPTIONS.find(f => f.id === task.freq)?.label || task.freq
              return (
                <div key={task.id} style={{
                  display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px',
                  background: 'var(--surface)', border: `1px solid ${task.enabled ? 'var(--border)' : 'var(--surface2)'}`,
                  borderRadius: 'var(--radius)', opacity: task.enabled ? 1 : 0.6,
                }}>
                  <span style={{ fontSize: 22 }}>{meta?.icon || '⏰'}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 2 }}>{meta?.label || task.type}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-dim)' }}>
                      {freqLabel} · {String(task.hour).padStart(2, '0')}:00
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <button
                      onClick={() => handleRun(task)}
                      disabled={running === task.id}
                      title="Exécuter maintenant"
                      style={{ padding: '5px 10px', background: 'var(--surface2)', border: '1px solid var(--border)', color: 'var(--text-muted)', borderRadius: 'var(--radius)', fontSize: 12 }}
                    >
                      {running === task.id ? '…' : '▶'}
                    </button>
                    <button
                      onClick={() => handleToggle(task)}
                      style={{ padding: '5px 10px', background: task.enabled ? 'var(--success)' : 'var(--surface2)', border: '1px solid var(--border)', color: '#fff', borderRadius: 'var(--radius)', fontSize: 11, fontWeight: 600 }}
                    >
                      {task.enabled ? 'ON' : 'OFF'}
                    </button>
                    <button
                      onClick={() => handleDeleteTask(task)}
                      style={{ padding: '5px 10px', background: 'transparent', border: '1px solid var(--danger)', color: 'var(--danger)', borderRadius: 'var(--radius)', fontSize: 12 }}
                    >
                      🗑
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </Section>

      {/* History */}
      {history.length > 0 && (
        <Section title="Historique des exécutions">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {history.slice(0, 20).map((entry, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 12px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', fontSize: 12 }}>
                <span>{entry.success ? '✅' : '❌'}</span>
                <span style={{ color: 'var(--text-muted)' }}>{getTaskLabel(entry.type)}</span>
                <span style={{ marginLeft: 'auto', color: 'var(--text-dim)', fontSize: 11 }}>
                  {entry.date ? new Date(entry.date).toLocaleString('fr-FR') : ''}
                </span>
                {entry.message && (
                  <span style={{ color: entry.success ? 'var(--success)' : 'var(--danger)', fontSize: 11 }}>{entry.message}</span>
                )}
              </div>
            ))}
          </div>
        </Section>
      )}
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

function getTaskLabel(type) {
  return TASK_TYPES.find(t => t.id === type)?.label || type
}
