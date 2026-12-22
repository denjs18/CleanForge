import { useState } from 'react'
import { Gamepad2 } from 'lucide-react'
import { act, confirm, toast, useBusy, useScan, useStore } from '../store.js'
import { bytes, daysAgo, memory, plural } from '../format.js'
import { Button, Field, List, Meter, OpenWindows, Row, Scan, Search, Section, Tabs } from '../ui.jsx'

function Processes() {
  const scan = useScan('processes')
  const { busy } = useStore()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('ram')
  async function close(p) {
    const name = p.known?.name || p.label || p.name
    const r = await act('process.close', { name: p.name }, { key: `close:${p.name}`, after: ['processes'] })
    if (!r) return
    if (!r.left) return toast(`${name} est fermé.`)
    // Le programme a refusé ou demande quelque chose : forcer est un choix explicite.
    if (await confirm({ title: `Forcer la fermeture de ${name} ?`, text: 'Le programme ne s’est pas fermé de lui-même. Le travail non enregistré sera perdu.', action: 'Forcer la fermeture', danger: true })) {
      act('process.close', { name: p.name, force: true }, { key: `close:${p.name}`, done: (x) => (x.left ? `${name} n’a pas pu être fermé.` : `${name} est fermé.`), after: ['processes'] })
    }
  }
  return (
    <Scan scan={scan}>
      {({ cpu, ramTotal, ramFree, processes }) => {
        const used = Math.round((100 * (ramTotal - ramFree)) / ramTotal)
        const list = processes.filter((p) => (p.ram > 20e6 || p.cpu > 1) && `${p.name} ${p.label} ${p.known?.name || ''}`.toLowerCase().includes(query.trim().toLowerCase())).sort((a, b) => b[sort] - a[sort])
        const mine = list.filter((p) => !p.system)
        const sys = list.filter((p) => p.system)
        const row = (p) => (
          <Row key={p.name} title={p.known?.name || p.label || p.name} detail={p.known?.description} sub={`${p.name}.exe${p.count > 1 ? `, ${plural(p.count, 'processus', 'processus')}` : ''}`}
            value={<><span>{memory(p.ram)}</span><span>{p.cpu.toLocaleString('fr-FR')} %</span></>} action={!p.system && <Button busy={busy[`close:${p.name}`]} onClick={() => close(p)}>Fermer</Button>} />
        )
        return (
          <>
            <div className="meters"><Meter label="Processeur" detail={`${cpu} %`} value={cpu} level={cpu >= 90 ? 'bad' : cpu >= 70 ? 'warn' : ''} /><Meter label="Mémoire" detail={`${memory(ramTotal - ramFree)} sur ${memory(ramTotal)}`} value={used} level={used >= 90 ? 'bad' : used >= 80 ? 'warn' : ''} /></div>
            <div className="filters"><Search value={query} onChange={setQuery} label="Rechercher un programme" /><select value={sort} aria-label="Trier par" onChange={(e) => setSort(e.target.value)}><option value="ram">Mémoire</option><option value="cpu">Processeur</option></select></div>
            <Section title="Vos programmes"><List empty="Aucun programme ne correspond.">{mine.map(row)}</List></Section>
            {sys.length > 0 && <Section title="Windows et services" hint="Nécessaires au PC : CleanForge ne les ferme pas."><List>{sys.map(row)}</List></Section>}
          </>
        )
      }}
    </Scan>
  )
}

function Services() {
  const scan = useScan('services')
  const { busy } = useStore()
  const modeOf = (s) => (s.mode === 'Auto' ? (s.delayed ? 'delayed' : 'auto') : 'manual')
  const set = (s, mode) => act('service.set', { name: s.name, label: s.label, mode, previous: modeOf(s) }, { key: `service:${s.name}`, done: `${s.label} : ${mode === 'manual' ? 'démarrage à la demande' : 'démarrage automatique'}.`, after: ['services'] })
  return (
    <Scan scan={scan}>
      {({ services }) => (
        <Section title="Services ajoutés par vos programmes" hint="« À la demande » : le service ne démarre plus avec Windows, seulement quand un programme l’appelle. Gardez en automatique ce qui touche à l’antivirus. Windows demande votre autorisation à chaque changement.">
          <List empty="Aucun service ajouté.">
            {services.map((s) => (
              <Row key={s.name} title={s.label} detail={s.description} value={s.running ? 'En marche' : 'Arrêté'}
                action={<select value={modeOf(s)} disabled={!!busy[`service:${s.name}`]} aria-label={`Démarrage de ${s.label}`} onChange={(e) => set(s, e.target.value)}><option value="auto">Automatique</option><option value="delayed">Automatique, différé</option><option value="manual">À la demande</option></select>} />
            ))}
          </List>
        </Section>
      )}
    </Scan>
  )
}

function Games() {
  const scan = useScan('games')
  const { app } = useStore()
  const busy = useBusy('game')
  const on = app.game
  return (
    <>
      <div className={`gamemode ${on ? 'on' : ''}`}>
        <Gamepad2 size={28} aria-hidden />
        <div>
          <h2>{on ? 'Mode jeu actif' : 'Mode jeu'}</h2>
          {on ? <>{on.changes.length ? <ul>{on.changes.map((c) => <li key={c}>{c}</li>)}</ul> : <p>Votre PC était déjà réglé pour le jeu.</p>}</> : <p>Passe l’alimentation en performances élevées et coupe l’enregistrement en arrière-plan. Vos réglages reviennent à l’identique quand vous l’arrêtez.</p>}
        </div>
        <Button kind={on ? 'plain' : 'primary'} busy={busy} onClick={() => act(on ? 'game.off' : 'game.on', {}, { key: 'game', done: on ? 'Mode jeu arrêté, vos réglages sont rétablis.' : 'Mode jeu activé.', after: ['power'] })}>{on ? 'Arrêter' : 'Activer'}</Button>
      </div>
      <Scan scan={scan}>
        {({ games }) => (
          <Section title={games.length ? plural(games.length, 'jeu installé', 'jeux installés') : 'Jeux'} action={<OpenWindows page="focus">Couper les notifications</OpenWindows>}>
            <List empty="Aucun jeu trouvé dans Steam, Epic Games, GOG, Battle.net, Xbox ou Minecraft.">
              {games.map((g) => <Row key={g.launcher + g.path} title={g.name} detail={g.launcher} sub={g.lastPlayed && `Joué ${daysAgo(g.lastPlayed)}`} value={g.size ? bytes(g.size) : null} action={<Button onClick={() => act('open', { path: g.path })}>Ouvrir le dossier</Button>} />)}
            </List>
          </Section>
        )}
      </Scan>
    </>
  )
}

const PLAN_NAMES = { '381b4222-f694-41f0-9685-ff5bb260df2e': 'Utilisation normale', '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c': 'Performances élevées', 'a1841308-3541-4fab-bc81-f71556f20b4a': 'Économie d’énergie' }
const MINUTES = [0, 1, 2, 3, 5, 10, 15, 20, 30, 45, 60, 120, 180, 300]

function Power() {
  const scan = useScan('power')
  const hardware = useScan('hardware', { auto: false })
  const delay = (setting, previous) => (e) => act('power.delay', { setting, minutes: Number(e.target.value), previous }, { done: 'Délai enregistré.', after: ['power'] })
  return (
    <Scan scan={scan}>
      {(d) => {
        const name = (p) => PLAN_NAMES[p.id] || p.name
        const active = d.plans.find((p) => p.id === d.active)
        const Delay = ({ label, setting }) => (
          <Field label={label}><select value={d[setting] ?? ''} disabled={d[setting] == null} onChange={delay(setting, d[setting])}>{d[setting] == null && <option value="">Non géré par ce PC</option>}{[...new Set([...MINUTES, d[setting]])].filter((m) => m != null).sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m === 0 ? 'Jamais' : `${m} min`}</option>)}</select></Field>
        )
        return (
          <>
            <Section title="Mode d’alimentation" hint="Sur un portable, les performances élevées vident la batterie plus vite.">
              <div className="choices" role="radiogroup" aria-label="Mode d’alimentation">
                {d.plans.map((p) => <button key={p.id} type="button" role="radio" aria-checked={p.id === d.active} onClick={() => p.id !== d.active && act('power.plan', { id: p.id, name: name(p), previous: active && { id: active.id, name: name(active) } }, { done: `Mode ${name(p)} activé.`, after: ['power'] })}>{name(p)}</button>)}
              </div>
              {d.plans.length === 1 && <p className="empty">Le fabricant de ce PC ne propose qu’un seul mode.</p>}
            </Section>
            <Section title="Mise en veille">
              <div className="fields"><Delay label="Éteindre l’écran, sur secteur" setting="screenAc" /><Delay label="Mettre en veille, sur secteur" setting="sleepAc" />{hardware.data?.battery !== null && <><Delay label="Éteindre l’écran, sur batterie" setting="screenDc" /><Delay label="Mettre en veille, sur batterie" setting="sleepDc" /></>}</div>
            </Section>
          </>
        )
      }}
    </Scan>
  )
}

const TABS = [{ id: 'programmes', label: 'Programmes ouverts', view: Processes }, { id: 'services', label: 'Services', view: Services }, { id: 'jeu', label: 'Jeux', view: Games }, { id: 'alimentation', label: 'Alimentation', view: Power }]
export default ({ tab, setTab }) => <Tabs tabs={TABS} value={tab} onChange={setTab} />
