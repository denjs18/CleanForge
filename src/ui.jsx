import { useEffect, useId, useRef, useState } from 'react'
import { AlertTriangle, CheckCircle2, ExternalLink, Info, OctagonAlert, RefreshCw, ShieldAlert, X } from 'lucide-react'
import { act, dismiss, useBusy, useStore } from './store.js'
import { num, seconds } from './format.js'

export function Button({ kind = 'plain', icon: Icon, busy, children, ...props }) {
  return (
    <button type="button" className={`btn ${kind}`} disabled={!!busy || props.disabled} {...props}>
      {busy ? <RefreshCw size={16} className="spin" aria-hidden /> : Icon && <Icon size={16} aria-hidden />}
      {children && <span>{children}</span>}
    </button>
  )
}
export const OpenWindows = ({ page, children }) => <Button icon={ExternalLink} onClick={() => act('open', { page })}>{children}</Button>

/** Barre d'avancement réelle : étape en cours, pourcentage, temps écoulé. */
export function ScanProgress({ scan, onCancel }) {
  const [now, setNow] = useState(Date.now())
  const finished = scan.status === 'finished'
  useEffect(() => { if (finished) return; const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t) }, [finished])
  const elapsed = finished ? scan.took : Math.max(0, Math.floor((now - scan.started) / 1000))
  return (
    <div className={`scan ${finished ? 'finished' : ''}`}>
      <div className="scan-top"><strong>{scan.pct} %</strong><span>{seconds(elapsed)}</span></div>
      <div className="bar" role="progressbar" aria-valuenow={scan.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Avancement"><i style={{ width: `${scan.pct}%` }} /></div>
      <div className="scan-bottom"><em aria-live="polite">{scan.label}</em>{!finished && onCancel && <Button kind="link" onClick={onCancel}>Annuler</Button>}</div>
    </div>
  )
}

/** Enveloppe d'une analyse : barre, erreur ou résultats. */
export function Scan({ scan, idle, tools, children }) {
  if (scan.status === 'running' || scan.status === 'finished') return <ScanProgress scan={scan} onCancel={scan.cancel} />
  if (scan.status === 'error') return <Notice kind="bad" title="L’analyse n’a pas abouti" action={<Button icon={RefreshCw} onClick={() => scan.run(scan.params)}>Réessayer</Button>}>{scan.error}</Notice>
  if (!scan.data) return idle || null
  return (
    <div className="fade">
      <div className="scan-done">
        <span>{scan.took ? `Scan terminé en ${seconds(scan.took)}${scan.data.analysed ? ` — ${num(scan.data.analysed)} éléments analysés` : ''}` : ''}</span>
        <span className="tools">{tools}<Button kind="link" icon={RefreshCw} onClick={() => scan.run(scan.params)}>Actualiser</Button></span>
      </div>
      {scan.error && <Notice kind="bad" title="La dernière analyse n’a pas abouti">{scan.error}</Notice>}
      {children(scan.data)}
    </div>
  )
}

const ICONS = { bad: OctagonAlert, warn: AlertTriangle, ok: CheckCircle2, info: Info }
export function Notice({ kind = 'info', title, action, children }) {
  const Icon = ICONS[kind]
  return (
    <div className={`notice ${kind}`} role={kind === 'bad' ? 'alert' : undefined}>
      <Icon size={20} aria-hidden /><div><strong>{title}</strong>{children && <p>{children}</p>}</div>{action}
    </div>
  )
}
export const Level = ({ kind }) => { const I = ICONS[kind]; return <I size={20} className={`level ${kind}`} aria-label={{ bad: 'À traiter', warn: 'À améliorer', ok: 'En ordre', info: 'Information' }[kind]} /> }

export const Section = ({ title, hint, action, children }) => (
  <section className="section">
    {(title || action) && <header><div><h2>{title}</h2>{hint && <p>{hint}</p>}</div>{action}</header>}
    {children}
  </section>
)
export const List = ({ children, empty }) => ([children].flat().filter(Boolean).length ? <ul className="list">{children}</ul> : <p className="empty">{empty}</p>)

/** Ligne de liste : repère à gauche, texte, valeurs, action. */
export const Row = ({ lead, title, detail, sub, value, action, dim, as: Tag = 'li' }) => (
  <Tag className={`row${dim ? ' dim' : ''}`}>
    {lead && <span className="lead">{lead}</span>}
    <span className="text"><span className="title">{title}</span>{detail && <span className="detail">{detail}</span>}{sub && <span className="sub" title={typeof sub === 'string' ? sub : undefined}>{sub}</span>}</span>
    {value != null && <span className="value">{value}</span>}
    {action && <span className="action">{action}</span>}
  </Tag>
)
export const AdminMark = () => <span className="admin" title="Windows demandera votre autorisation"><ShieldAlert size={14} aria-hidden /> Autorisation demandée</span>

export function Meter({ label, detail, value, level }) {
  return (
    <div className="meter">
      <div><strong>{label}</strong><span>{detail}</span></div>
      <div className={`bar ${level || ''}`} role="meter" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} aria-label={label}><i style={{ width: `${value}%` }} /></div>
    </div>
  )
}

export function Switch({ checked, label, busy, onChange }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label} className="switch" disabled={!!busy} onClick={() => onChange(!checked)}><i /></button>
}

export function Tabs({ tabs, value, onChange }) {
  const id = useId()
  const refs = useRef({})
  const current = tabs.find((t) => t.id === value) || tabs[0]
  const move = (e) => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!d) return
    const next = tabs[(tabs.indexOf(current) + d + tabs.length) % tabs.length]
    onChange(next.id)
    refs.current[next.id].focus()
  }
  return (
    <>
      <div className="tabs" role="tablist" onKeyDown={move}>
        {tabs.map((t) => (
          <button key={t.id} ref={(el) => { refs.current[t.id] = el }} type="button" role="tab" id={`${id}-${t.id}`} aria-selected={t === current} aria-controls={`${id}-panel`} tabIndex={t === current ? 0 : -1} onClick={() => onChange(t.id)}>{t.label}</button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${current.id}`} key={current.id}><current.view /></div>
    </>
  )
}

export const Search = ({ value, onChange, label }) => <input type="search" className="search" value={value} placeholder={label} aria-label={label} onChange={(e) => onChange(e.target.value)} />
export const Field = ({ label, children }) => <label className="field"><span>{label}</span>{children}</label>

export function ActProgress({ name, onCancel }) {
  const busy = useBusy(name)
  const [started, setStarted] = useState(null)
  useEffect(() => { setStarted(busy ? Date.now() : null) }, [!!busy])
  if (!busy || !started) return null
  return <ScanProgress scan={{ status: 'running', started, pct: busy.pct, label: busy.label || 'En cours' }} onCancel={onCancel && (() => onCancel(busy))} />
}

export function Toasts() {
  const { toasts } = useStore()
  return (
    <div className="toasts" role="status">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`}>
          <span>{t.text}</span>
          {t.undo && <button type="button" onClick={() => { dismiss(t.id); t.undo() }}>Annuler</button>}
          <button type="button" aria-label="Fermer" onClick={() => dismiss(t.id)}><X size={16} /></button>
        </div>
      ))}
    </div>
  )
}

export function Confirm() {
  const { confirm } = useStore()
  const ref = useRef()
  useEffect(() => { if (confirm && !ref.current.open) ref.current.showModal() }, [confirm])
  if (!confirm) return null
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); confirm.answer(false) }} aria-labelledby="confirm-title">
      <h2 id="confirm-title">{confirm.title}</h2>
      <p>{confirm.text}</p>
      <div className="dialog-actions">
        <Button onClick={() => confirm.answer(false)}>Annuler</Button>
        <Button kind={confirm.danger ? 'danger' : 'primary'} onClick={() => confirm.answer(true)}>{confirm.action}</Button>
      </div>
    </dialog>
  )
}
