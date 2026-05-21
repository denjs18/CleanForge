const LEVEL_STYLE = {
  critical: { bg: 'rgba(231,111,111,0.07)', border: 'rgba(231,111,111,0.28)', color: 'var(--danger)',  dot: 'var(--danger)',  label: 'Critique' },
  warning:  { bg: 'rgba(242,185,75,0.07)',  border: 'rgba(242,185,75,0.28)',  color: 'var(--warning)', dot: 'var(--warning)', label: 'Attention' },
  info:     { bg: 'rgba(76,139,245,0.06)',  border: 'rgba(76,139,245,0.22)',  color: 'var(--info)',    dot: 'var(--info)',    label: 'Info' },
  good:     { bg: 'rgba(63,174,106,0.07)',  border: 'rgba(63,174,106,0.25)',  color: 'var(--success)', dot: 'var(--success)', label: 'Bon état' },
}

export default function TipsPanel({ tips }) {
  if (!tips || tips.length === 0) return null

  const sorted = [...tips].sort((a, b) => {
    const order = { critical: 0, warning: 1, info: 2, good: 3 }
    return (order[a.level] ?? 4) - (order[b.level] ?? 4)
  })

  return (
    <div style={{ marginBottom: 20 }}>
      <h3 style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 10 }}>
        Analyse & Conseils
      </h3>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {sorted.map((tip, i) => {
          const s = LEVEL_STYLE[tip.level] || LEVEL_STYLE.info
          return (
            <div key={i} style={{
              display: 'flex', gap: 12, padding: '12px 14px',
              background: s.bg, border: `1px solid ${s.border}`,
              borderRadius: 'var(--radius)', alignItems: 'flex-start',
            }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: s.dot, flexShrink: 0, marginTop: 5 }} />
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 2, color: 'var(--text)' }}>{tip.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>{tip.body}</div>
                {tip.action && (
                  <button
                    onClick={tip.action.fn}
                    style={{
                      marginTop: 8, padding: '5px 12px',
                      background: s.dot, color: '#fff',
                      borderRadius: 6, fontSize: 12, fontWeight: 600,
                    }}
                  >
                    {tip.action.label}
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
