const COLORS = {
  success: { bg: 'var(--surface)',  border: 'rgba(63,174,106,0.4)',  dot: 'var(--success)' },
  error:   { bg: 'var(--surface)',  border: 'rgba(231,111,111,0.4)', dot: 'var(--danger)'  },
  warning: { bg: 'var(--surface)',  border: 'rgba(242,185,75,0.4)',  dot: 'var(--warning)' },
  info:    { bg: 'var(--surface)',  border: 'rgba(76,139,245,0.4)',  dot: 'var(--info)'    },
}

export default function Toast({ message, type = 'success' }) {
  const c = COLORS[type] || COLORS.success
  return (
    <div style={{
      background: c.bg,
      border: `1px solid ${c.border}`,
      borderRadius: 'var(--radius)',
      padding: '11px 16px',
      display: 'flex',
      alignItems: 'center',
      gap: 10,
      minWidth: 260,
      maxWidth: 380,
      fontSize: 13,
      color: 'var(--text)',
      boxShadow: 'var(--shadow-card-hover)',
      animation: 'slideIn 0.2s ease',
    }}>
      <span style={{ width: 8, height: 8, borderRadius: '50%', background: c.dot, flexShrink: 0 }} />
      <span style={{ flex: 1 }}>{message}</span>
      <style>{`@keyframes slideIn { from { transform: translateX(16px); opacity: 0; } to { transform: none; opacity: 1; } }`}</style>
    </div>
  )
}
