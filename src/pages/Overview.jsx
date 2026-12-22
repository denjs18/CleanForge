import { ArrowRight, FileDown, ScanLine } from 'lucide-react'
import { savePdf, toast, useScan, useStore } from '../store.js'
import { bytes, date, dateTime, num, plural, seconds } from '../format.js'
import { Button, Level, List, Meter, Notice, Row, ScanProgress, Section } from '../ui.jsx'

const MODULES = [['storage', 'Stockage'], ['startup', 'Démarrage'], ['drivers', 'Pilotes'], ['security', 'Sécurité'], ['updates', 'Mises à jour'], ['system', 'Système']]
const TARGET = { systeme: ['securite', 'windows'], securite: ['securite', 'protection'], applications: ['applications', 'demarrage'], nettoyage: ['nettoyage', 'fichiers'], materiel: ['materiel', 'pilotes'] }

function verdict(report) {
  const bad = report.findings.filter((f) => f.level === 'bad').length
  if (bad) return `${plural(bad, 'problème à traiter', 'problèmes à traiter')}`
  if (Object.keys(report.errors || {}).length) return 'Bilan incomplet'
  if (report.findings.length) return 'Votre PC va bien, avec quelques améliorations possibles'
  return 'Votre PC va bien'
}

async function pdf() {
  try { const file = await savePdf(); if (file) toast('Bilan enregistré en PDF.') } catch (e) { toast(e.message, { kind: 'error' }) }
}

export default function Overview({ go }) {
  const { app } = useStore()
  const scan = useScan('overview', { auto: false })
  const running = scan.status === 'running' || scan.status === 'finished'
  const report = scan.data || app.reports[0]
  const past = app.reports.filter((r) => r.date !== report?.date).slice(0, 6)

  if (running) {
    const active = Object.values(scan.modules).filter((m) => m.status === 'run')
    return (
      <div className="overview-run">
        <ScanProgress scan={{ ...scan, label: scan.status === 'finished' ? 'Terminé' : active[0]?.label || 'Préparation' }} onCancel={scan.cancel} />
        <ul className="modules">
          {MODULES.map(([id, label]) => {
            const m = scan.modules[id]
            const text = !m ? 'En attente' : m.status === 'done' ? 'Terminé' : m.status === 'error' ? 'Non vérifié' : `En cours ${m.pct} %`
            return <li key={id} className={m?.status}><span>{label}</span><div className="bar"><i style={{ width: `${m?.pct || 0}%` }} /></div><span>{text}</span></li>
          })}
        </ul>
      </div>
    )
  }

  if (!report) {
    return (
      <div className="first">
        <p>CleanForge examine vos disques, les programmes lancés au démarrage, les pilotes, la protection et les mises à jour de Windows. Rien n’est modifié pendant l’analyse.</p>
        <Button kind="primary big" icon={ScanLine} onClick={() => scan.run()}>Scanner tout</Button>
        {scan.error && <Notice kind="bad" title="L’analyse n’a pas abouti">{scan.error}</Notice>}
      </div>
    )
  }

  const errors = Object.entries(report.errors || {})
  return (
    <div className="fade">
      <div className="summary">
        <div className={`score ${report.score >= 80 ? 'ok' : report.score >= 55 ? 'warn' : 'bad'}`}><strong>{report.score}</strong><span>sur 100</span></div>
        <div>
          <h2>{verdict(report)}</h2>
          <p>{scan.data ? `Scan terminé en ${seconds(report.seconds)} — ${num(report.analysed)} éléments analysés` : `Dernier bilan le ${dateTime(report.date)}`}</p>
        </div>
        <div className="summary-actions"><Button kind="primary" icon={ScanLine} onClick={() => scan.run()}>Scanner tout</Button><Button icon={FileDown} onClick={pdf}>Enregistrer en PDF</Button></div>
      </div>

      <Section title="Ce qui mérite votre attention" hint={report.findings.length ? 'Chaque point retire à la note la valeur indiquée.' : undefined}>
        <List empty={Object.keys(report.errors || {}).length ? 'Rien à signaler dans ce qui a pu être vérifié.' : 'Rien à signaler.'}>
          {report.findings.map((f) => {
            const [page, tab] = f.title.includes('mise') && f.page === 'securite' && /installer/.test(f.title) ? ['securite', 'mises-a-jour'] : TARGET[f.page]
            return <Row key={f.title} lead={<Level kind={f.level} />} title={f.title} detail={f.detail} value={`−${f.points}`} action={<Button icon={ArrowRight} onClick={() => go(page, tab)}>Voir</Button>} />
          })}
        </List>
        {errors.length > 0 && <Notice title="Certains points n’ont pas pu être vérifiés">{errors.map(([k, v]) => `${MODULES.find(([m]) => m === k)[1]} : ${v}`).join(' ')}</Notice>}
      </Section>

      <div className="columns">
        <Section title="Disques">
          {report.volumes.map((v) => { const used = Math.round((100 * (v.size - v.free)) / v.size); return <Meter key={v.id} label={`${v.name || 'Disque'} (${v.id})`} detail={`${bytes(v.free)} libres sur ${bytes(v.size)}`} value={used} level={used >= 95 ? 'bad' : used >= 85 ? 'warn' : ''} /> })}
        </Section>
        {report.pc && <Section title="Ce PC"><dl><dt>Modèle</dt><dd>{[report.pc.maker, report.pc.model].filter(Boolean).join(' ') || 'Inconnu'}</dd><dt>Windows</dt><dd>{report.pc.os}</dd><dt>Processeur</dt><dd>{report.pc.cpu}</dd><dt>Mémoire</dt><dd>{Math.round(report.pc.ram / 2 ** 30)} Go</dd></dl></Section>}
        {past.length > 0 && <Section title="Bilans précédents"><dl>{past.map((r) => [<dt key={r.date}>{date(r.date)}</dt>, <dd key={`${r.date}n`}>{r.score} sur 100</dd>])}</dl></Section>}
      </div>
    </div>
  )
}
