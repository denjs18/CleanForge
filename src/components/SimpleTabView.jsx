/**
 * Shared wrapper for simple-mode tab views.
 * Provides a consistent status card + optional action buttons layout.
 */
export function SimpleStatus({ icon, title, description, color = 'var(--success)' }) {
  return (
    <div style={{
      display: 'flex', gap: 14, alignItems: 'flex-start', padding: '16px 18px',
      background: `${color}18`, border: `1px solid ${color}55`, borderRadius: 12, marginBottom: 16,
    }}>
      <span style={{ fontSize: 28, flexShrink: 0 }}>{icon}</span>
      <div>
        <div style={{ fontWeight: 700, fontSize: 15, color, marginBottom: 4 }}>{title}</div>
        {description && <div style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.5 }}>{description}</div>}
      </div>
    </div>
  )
}

export function SimpleAction({ icon, label, description, onClick, disabled, color = 'var(--accent)' }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{
        width: '100%', display: 'flex', alignItems: 'center', gap: 14, padding: '14px 18px',
        background: 'var(--surface)', border: `1px solid ${disabled ? 'var(--border)' : color}`,
        borderRadius: 12, textAlign: 'left', cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.6 : 1, transition: 'all 0.15s',
        marginBottom: 10,
      }}
    >
      <span style={{ fontSize: 24, flexShrink: 0 }}>{icon}</span>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 600, fontSize: 14, color }}>{label}</div>
        {description && <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>{description}</div>}
      </div>
      <span style={{ fontSize: 18, color, flexShrink: 0 }}>›</span>
    </button>
  )
}
