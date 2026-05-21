import { RefreshCw } from 'lucide-react'

export default function TabLayout({ title, icon, onRefresh, loading, children }) {
  return (
    <div className="page-enter" style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      <header style={{
        padding: '18px 28px',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexShrink: 0,
        background: 'var(--surface)',
        boxShadow: '0 1px 4px rgba(29,39,54,0.04)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 20 }}>{icon}</span>
          <h2 style={{ fontSize: 18, fontWeight: 700, color: 'var(--text)' }}>{title}</h2>
          {loading && <Spinner />}
        </div>
        {onRefresh && (
          <button
            onClick={onRefresh}
            disabled={loading}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '7px 14px',
              background: 'var(--surface2)',
              border: '1px solid var(--border)',
              color: 'var(--text-muted)',
              borderRadius: 'var(--radius)',
              fontSize: 13, fontWeight: 500,
            }}
          >
            <RefreshCw size={13} strokeWidth={2} style={{ animation: loading ? 'spin 0.8s linear infinite' : 'none' }} />
            {loading ? 'Actualisation…' : 'Actualiser'}
          </button>
        )}
      </header>
      <div style={{ flex: 1, overflow: 'auto', padding: 28, background: 'var(--bg)' }}>
        {children}
      </div>
    </div>
  )
}

function Spinner() {
  return (
    <span style={{
      display: 'inline-block', width: 15, height: 15,
      border: '2px solid var(--border)', borderTop: '2px solid var(--accent)',
      borderRadius: '50%', animation: 'spin 0.8s linear infinite',
    }} />
  )
}
