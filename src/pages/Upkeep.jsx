import { useState } from 'react'
import { act, useScan, useStore } from '../store.js'
import { bytes, dateTime } from '../format.js'
import { Button, Field, List, Row, Scan, Section, Switch, Tabs } from '../ui.jsx'

const DAYS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']
const HINTS = {
  nettoyage: 'Vide les fichiers temporaires de plus de 24 heures, le cache Internet de Windows et les rapports de plantage. Vos fichiers ne sont pas concernés.',
  bilan: 'Refait le bilan et vous prévient par une notification s’il trouve un problème.',
}

function Task({ task }) {
  const { busy } = useStore()
  const [plan, setPlan] = useState(task.plan || { frequency: 'weekly', time: '12:30', day: 1 })
  const key = `task:${task.name}`
  const save = (next) => act('tasks.set', { name: task.name, ...next }, { key, done: 'Planification enregistrée.', after: ['tasks'] })
  const change = (patch) => { const next = { ...plan, ...patch }; setPlan(next); if (task.registered && next.time) save(next) }
  return (
    <Section title={task.label} hint={HINTS[task.name]} action={<Switch checked={task.registered} label={task.label} busy={busy[key]} onChange={(on) => (on ? save(plan) : act('tasks.remove', { name: task.name }, { key, done: 'Planification arrêtée.', after: ['tasks'] }))} />}>
      <div className="fields">
        <Field label="Fréquence"><select value={plan.frequency} onChange={(e) => change({ frequency: e.target.value, day: 1 })}><option value="daily">Tous les jours</option><option value="weekly">Toutes les semaines</option><option value="monthly">Tous les mois</option></select></Field>
        {plan.frequency === 'weekly' && <Field label="Jour"><select value={plan.day} onChange={(e) => change({ day: Number(e.target.value) })}>{[1, 2, 3, 4, 5, 6, 0].map((d) => <option key={d} value={d}>{DAYS[d]}</option>)}</select></Field>}
        {plan.frequency === 'monthly' && <Field label="Jour du mois"><select value={plan.day} onChange={(e) => change({ day: Number(e.target.value) })}>{Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></Field>}
        <Field label="Heure"><input type="time" value={plan.time} onChange={(e) => setPlan({ ...plan, time: e.target.value })} onBlur={() => change({})} /></Field>
      </div>
      {task.registered && <p className="note">{task.next ? `Prochain passage le ${dateTime(task.next)}. Si le PC est éteint à ce moment, il se fera au prochain démarrage.` : 'Enregistrée dans Windows.'}{task.last && ` Dernier passage le ${dateTime(task.last)}.`}</p>}
    </Section>
  )
}
const Schedule = () => { const scan = useScan('tasks'); return <Scan scan={scan}>{({ tasks }) => tasks.map((t) => <Task key={t.name} task={t} />)}</Scan> }

function Journal() {
  const { app, busy } = useStore()
  return (
    <Section title="Ce que CleanForge a fait" hint="Les réglages modifiés peuvent être rétablis d’ici.">
      <List empty="Aucune action pour l’instant.">
        {app.journal.map((e) => (
          <Row key={e.id} dim={!!e.undoneAt} title={e.label} detail={e.detail} sub={dateTime(e.date)} value={e.undoneAt ? 'Annulé' : e.freed ? bytes(e.freed) : null}
            action={e.undo && !e.undoneAt && <Button busy={busy[`undo:${e.id}`]} onClick={() => act('journal.undo', { id: e.id }, { key: `undo:${e.id}`, done: 'Réglage rétabli.', after: ['startup', 'services', 'power'] })}>Rétablir</Button>} />
        ))}
      </List>
    </Section>
  )
}

const TABS = [{ id: 'planification', label: 'Planification', view: Schedule }, { id: 'journal', label: 'Journal', view: Journal }]
export default ({ tab, setTab }) => <Tabs tabs={TABS} value={tab} onChange={setTab} />
