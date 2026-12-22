import { useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import { act, useBusy, useScan } from '../store.js'
import { date, plural } from '../format.js'
import { Button, Level, List, Meter, Notice, OpenWindows, Row, Scan, Search, Section, Tabs } from '../ui.jsx'

function Drivers() {
  const scan = useScan('drivers')
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)
  return (
    <Scan scan={scan}>
      {({ drivers }) => {
        const unsigned = drivers.filter((d) => !d.signed)
        const old = drivers.filter((d) => d.signed && d.old)
        const row = (d, i) => <Row key={d.name + d.version + i} lead={<Level kind={!d.signed ? 'warn' : d.old ? 'info' : 'ok'} />} title={d.name} detail={[d.vendor, `version ${d.version}`].filter(Boolean).join(', ')} value={date(d.date)} />
        const rest = drivers.filter((d) => `${d.name} ${d.vendor}`.toLowerCase().includes(query.trim().toLowerCase()))
        return (
          <>
            {unsigned.length > 0 ? <Section title={plural(unsigned.length, 'pilote non signé', 'pilotes non signés')} hint="Leur auteur n’est pas garanti par Windows. Réinstallez-les depuis le site du fabricant."><List>{unsigned.map(row)}</List></Section> : <Notice kind="ok" title="Tous les pilotes sont signés" />}
            {old.length > 0 && <Section title={plural(old.length, 'pilote de plus de cinq ans', 'pilotes de plus de cinq ans')} hint="Sans gravité si l’appareil fonctionne bien. Sinon, cherchez une version récente chez le fabricant."><List>{old.map(row)}</List></Section>}
            <Section title="Tous les pilotes" action={<span className="buttons"><OpenWindows page="devices">Gestionnaire de périphériques</OpenWindows><OpenWindows page="updates">Chercher des mises à jour</OpenWindows></span>}>
              <div className="filters"><Search value={query} onChange={setQuery} label="Rechercher un pilote" /></div>
              <List empty="Aucun pilote ne correspond.">{rest.slice(0, all || query ? undefined : 20).map(row)}</List>
              {!all && !query && rest.length > 20 && <Button onClick={() => setAll(true)}>Afficher les {rest.length} pilotes</Button>}
            </Section>
          </>
        )
      }}
    </Scan>
  )
}

function Battery() {
  const scan = useScan('hardware')
  const busy = useBusy('hardware.temperatures')
  const [read, setRead] = useState(null)
  return (
    <Scan scan={scan}>
      {({ battery, zones }) => {
        const health = battery?.design && battery.full ? Math.min(100, Math.round((100 * battery.full) / battery.design)) : null
        const temps = read || zones
        return (
          <>
            <Section title="Batterie">
              {!battery ? <p className="empty">Ce PC n’a pas de batterie.</p> : (
                <>
                  <div className="meters"><Meter label="Charge" detail={`${battery.charge} %${battery.plugged ? ', branchée' : ''}`} value={battery.charge} level={battery.charge < 15 && !battery.plugged ? 'warn' : ''} />{health != null && <Meter label="Capacité restante" detail={`${health} % de la capacité d’origine`} value={health} level={health < 50 ? 'bad' : health < 70 ? 'warn' : ''} />}</div>
                  {health != null && <p className="note">{health < 50 ? 'La batterie est très usée : prévoyez son remplacement.' : health < 70 ? 'La batterie est usée, son autonomie a nettement baissé.' : 'La batterie est en bon état.'}{battery.cycles > 0 && ` ${plural(battery.cycles, 'cycle de charge', 'cycles de charge')}.`}</p>}
                </>
              )}
            </Section>
            <Section title="Températures">
              {temps.length ? <List>{temps.map((z) => <Row key={z.name} lead={<Level kind={z.celsius >= 90 ? 'bad' : z.celsius >= 75 ? 'warn' : 'ok'} />} title={z.name.replace(/^ACPI\\ThermalZone\\|_\d+$/g, '').replace(/^\\_TZ\./, '') || 'Capteur'} value={`${Math.round(z.celsius)} °C`} />)}</List> : (
                <Notice title="Aucune température lue" action={!read && <Button icon={ShieldAlert} busy={busy} onClick={async () => { const r = await act('hardware.temperatures', {}); if (r) setRead([r.zones || []].flat()) }}>Lire avec autorisation</Button>}>
                  {read ? 'La carte mère de ce PC ne communique pas ses températures à Windows.' : 'Windows réserve souvent cette lecture aux administrateurs.'}
                </Notice>
              )}
            </Section>
          </>
        )
      }}
    </Scan>
  )
}

function Screens() {
  const scan = useScan('hardware')
  return (
    <Scan scan={scan}>
      {({ screens = [], cards, modes, native }) => (
        <>
          <Section title="Écrans" action={<OpenWindows page="display">Paramètres d’affichage</OpenWindows>}>
            <List empty="Aucun écran détecté.">
              {screens.map((s, i) => {
                const best = modes.find((m) => m.width === s.width && m.height === s.height)?.refresh || 0
                // Avec plusieurs écrans, Windows ne dit pas à quel écran appartient chaque mode.
                const slow = screens.length === 1 && best > s.refresh + 5
                const blurry = screens.length === 1 && native.length === 1 && native[0].width > 0 && native[0].width !== s.width && native[0].width !== s.height
                return <Row key={i} lead={<Level kind={slow || blurry ? 'warn' : 'ok'} />} title={s.label || `Écran ${i + 1}`} value={`${s.width} × ${s.height}, ${s.refresh} Hz`}
                  detail={blurry ? `L’image serait plus nette en ${native[0].width} × ${native[0].height}, la définition de l’écran.` : slow ? `Cet écran peut afficher ${best} Hz : l’image sera plus fluide.` : s.scale !== 1 ? `Agrandissement de ${Math.round(s.scale * 100)} %` : null} />
              })}
            </List>
          </Section>
          <Section title="Carte graphique"><List empty="Aucune carte graphique détectée.">{cards.map((c, i) => <Row key={i} title={c.name} detail={`Pilote ${c.driver}`} />)}</List></Section>
        </>
      )}
    </Scan>
  )
}

function Network() {
  const scan = useScan('network')
  return (
    <Scan scan={scan}>
      {({ adapters, connections, ping }) => (
        <>
          {ping == null ? <Notice kind="warn" title="Pas de réponse d’Internet" action={<OpenWindows page="network">Paramètres réseau</OpenWindows>}>La connexion est coupée, ou votre réseau bloque ce test.</Notice> : <Notice kind={ping > 150 ? 'warn' : 'ok'} title={`Connexion à Internet : réponse en ${ping} ms`}>{ping > 150 ? 'C’est lent. Rapprochez-vous de la box ou branchez un câble.' : null}</Notice>}
          <Section title="Connexions"><List empty="Aucune interface réseau.">{adapters.map((a) => <Row key={a.name} dim={!a.up} title={a.name} detail={a.description} sub={[a.ipv4 && `Adresse ${a.ipv4}`, a.gateway && `box ${a.gateway}`, [a.dns].flat().filter(Boolean).length && `DNS ${[a.dns].flat().join(', ')}`].filter(Boolean).join(', ')} value={a.up ? a.speed : 'Inactive'} />)}</List></Section>
          <Section title="Programmes connectés à Internet"><List empty="Aucun programme connecté.">{connections.map((c) => <Row key={c.name} title={c.name} sub={[c.remotes].flat().join(', ')} value={plural(c.count, 'connexion', 'connexions')} />)}</List></Section>
        </>
      )}
    </Scan>
  )
}

const TABS = [{ id: 'pilotes', label: 'Pilotes', view: Drivers }, { id: 'batterie', label: 'Batterie et températures', view: Battery }, { id: 'ecrans', label: 'Écrans', view: Screens }, { id: 'reseau', label: 'Réseau', view: Network }]
export default ({ tab, setTab }) => <Tabs tabs={TABS} value={tab} onChange={setTab} />
