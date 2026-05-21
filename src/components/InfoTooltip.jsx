import { useState } from 'react'

export default function InfoTooltip({ text }) {
  const [open, setOpen] = useState(false)
  return (
    <span style={{ position: 'relative', display: 'inline-block' }}>
      <button
        onClick={() => setOpen(v => !v)}
        style={{
          width: 16, height: 16, borderRadius: '50%',
          background: open ? 'var(--accent)' : 'var(--surface2)',
          border: '1px solid var(--border)',
          color: 'var(--text-muted)', fontSize: 10, fontWeight: 700,
          lineHeight: 1, cursor: 'pointer', flexShrink: 0,
        }}
      >?</button>
      {open && (
        <>
          <div
            onClick={() => setOpen(false)}
            style={{ position: 'fixed', inset: 0, zIndex: 99 }}
          />
          <div style={{
            position: 'absolute', bottom: '120%', left: '50%', transform: 'translateX(-50%)',
            background: 'var(--surface)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius)', padding: '10px 12px',
            width: 280, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6,
            boxShadow: 'var(--shadow-card-hover)', zIndex: 100,
          }}>
            {text}
          </div>
        </>
      )}
    </span>
  )
}
