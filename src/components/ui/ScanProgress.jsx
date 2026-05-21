import { useState, useEffect, useRef } from 'react'

/**
 * Animated scan progress bar.
 * steps: [{ label: string, from: number }] — step label shown when pct >= from
 * ready: boolean — actual scan data received; triggers completion to 100%
 * onDone: () => void — called 1s after reaching 100%
 * summary: string — shown after completion (e.g. "42 éléments analysés")
 */
export default function ScanProgress({ steps, ready, onDone, summary = '' }) {
  const [pct, setPct] = useState(0)
  const [stepLabel, setStepLabel] = useState(steps[0]?.label ?? '')
  const [completing, setCompleting] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const doneRef = useRef(false)

  // Elapsed seconds counter
  useEffect(() => {
    const t = setInterval(() => setElapsed(s => s + 1), 1000)
    return () => clearInterval(t)
  }, [])

  // Update displayed step label as pct advances
  useEffect(() => {
    if (completing) return
    const step = [...steps].reverse().find(s => pct >= s.from) ?? steps[0]
    if (step) setStepLabel(step.label)
  }, [pct, steps, completing])

  // Core animation loop — each tick schedules the next
  useEffect(() => {
    if (doneRef.current) return

    if (ready) {
      doneRef.current = true
      setPct(100)
      setCompleting(true)
      const t = setTimeout(() => onDone?.(), 1000)
      return () => clearTimeout(t)
    }

    if (pct >= 90) return // plateau: wait for ready

    const delay = 50 + Math.random() * 50
    const t = setTimeout(() => setPct(p => p + 1), delay)
    return () => clearTimeout(t)
  }, [pct, ready, onDone])

  const barColor = completing ? 'var(--success)' : 'var(--accent)'

  return (
    <div style={{
      padding: '20px 24px',
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius-lg)',
      boxShadow: 'var(--shadow-card)',
      marginBottom: 20,
      animation: 'fadeUp 0.2s ease-out both',
    }}>
      {/* Bar + percentage */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 10 }}>
        <div style={{ flex: 1, height: 8, background: 'var(--surface2)', borderRadius: 4, overflow: 'hidden' }}>
          <div style={{
            height: '100%',
            width: `${pct}%`,
            background: barColor,
            borderRadius: 4,
            transition: 'width 0.15s ease, background 0.35s ease',
          }} />
        </div>
        <span style={{ fontSize: 14, fontWeight: 600, color: 'var(--text)', minWidth: 38, textAlign: 'right' }}>
          {pct}%
        </span>
      </div>

      {/* Step label + elapsed */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{
          fontSize: 13,
          color: completing ? 'var(--success)' : 'var(--text-muted)',
          fontStyle: 'italic',
          transition: 'color 0.3s',
        }}>
          {completing
            ? `✓ Scan terminé${summary ? ` — ${summary}` : ''}`
            : stepLabel}
        </span>
        <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{elapsed}s</span>
      </div>
    </div>
  )
}
