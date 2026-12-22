import { useState } from 'react'
import { act, confirm, useBusy, useScan, useStore } from '../store.js'
import { bytes, date, daysAgo, plural } from '../format.js'
import { ActProgress, AdminMark, Button, List, Notice, Row, Scan, Search, Section, Switch, Tabs } from '../ui.jsx'

function Startup() {
  const scan = useScan('startup')
  const { busy } = useStore()
  const set = (i, enabled) => act('startup.set', { source: i.source, name: i.name, label: i.known?.name || i.label, admin: i.admin, enabled }, {
    key: `startup:${i.source}:${i.name}`, done: `${i.known?.name || i.label} ${enabled ? 'se lancera' : 'ne se lancera plus'} avec Windows.`, after: ['startup'],
  })
  const row = (i) => (
    <Row key={`${i.source}:${i.name}`} dim={!i.enabled} title={i.known?.name || i.label} detail={i.known?.description} sub={i.command}
      value={i.admin && <AdminMark />} action={<Switch checked={i.enabled} label={`Lancer ${i.label} avec Windows`} busy={busy[`startup:${i.source}:${i.name}`]} onChange={(v) => set(i, v)} />} />
  )
  return (
    <Scan scan={scan}>
      {({ items }) => {
        const useless = items.filter((i) => i.enabled && i.useless)
        const active = items.filter((i) => i.enabled && !i.useless)
        const off = items.filter((i) => !i.enabled)
        const all = () => act('startup.disable', { items: useless.map((i) => ({ source: i.source, name: i.name, label: i.known?.name || i.label, admin: i.admin })) }, { done: (r) => `${plural(r.done, 'programme désactivé', 'programmes désactivés')}. Vous pouvez les réactiver ici.`, after: ['startup'] })
        return (
          <>
            {useless.length > 0 && <Section title="À désactiver sans risque" hint="Vous pourrez toujours ouvrir ces programmes vous-même." action={<Button kind="primary" busy={busy['startup.disable']} onClick={all}>Tout désactiver</Button>}><List>{useless.map(row)}</List></Section>}
            <Section title="Lancés avec Windows"><List empty="Aucun autre programme.">{active.map(row)}</List></Section>
            {off.length > 0 && <Section title="Désactivés"><List>{off.map(row)}</List></Section>}
          </>
        )
      }}
    </Scan>
  )
}

const SORTS = { name: ['Nom', (a, b) => a.name.localeCompare(b.name, 'fr')], size: ['Taille', (a, b) => b.size - a.size], used: ['Moins utilisées d’abord', (a, b) => (a.lastUsed || '9').localeCompare(b.lastUsed || '9')] }
const HALF_YEAR = 182 * 86_400_000

function Installed() {
  const scan = useScan('apps')
  const busy = useBusy('apps.uninstall')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState('name')
  const [old, setOld] = useState(false)
  async function uninstall(a) {
    if (!await confirm({ title: `Désinstaller ${a.name} ?`, text: 'Le programme de désinstallation de l’application va s’ouvrir. Suivez ses étapes.', action: 'Désinstaller', danger: true })) return
    await act('apps.uninstall', { id: a.id, name: a.name }, { done: (r) => (r.removed ? `${a.name} est désinstallé.` : `${a.name} est toujours installé.`), after: ['apps'] })
  }
  return (
    <Scan scan={scan}>
      {({ apps }) => {
        const unused = (a) => a.lastUsed && Date.now() - new Date(a.lastUsed) > HALF_YEAR
        const list = apps.filter((a) => (!old || unused(a)) && `${a.name} ${a.publisher}`.toLowerCase().includes(query.trim().toLowerCase())).sort(SORTS[sort][1])
        return (
          <>
            <div className="filters">
              <Search value={query} onChange={setQuery} label="Rechercher une application" />
              <select value={sort} aria-label="Trier par" onChange={(e) => setSort(e.target.value)}>{Object.entries(SORTS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}</select>
              <label className="check"><input type="checkbox" checked={old} onChange={(e) => setOld(e.target.checked)} /> Pas ouvertes depuis 6 mois</label>
            </div>
            {busy && <Notice title="Désinstallation en cours">Terminez-la dans la fenêtre de l’application.</Notice>}
            <List empty={old ? 'Aucune application connue pour être délaissée.' : 'Aucune application ne correspond.'}>
              {list.map((a) => (
                <Row key={a.id} title={a.name} detail={[a.publisher, a.version && `version ${a.version}`].filter(Boolean).join(', ')}
                  sub={a.lastUsed ? `Ouverte ${daysAgo(a.lastUsed)}` : a.installed ? `Installée le ${date(a.installed)}` : null}
                  value={a.size ? bytes(a.size) : null} action={a.removable && <Button disabled={!!busy} onClick={() => uninstall(a)}>Désinstaller</Button>} />
              ))}
            </List>
          </>
        )
      }}
    </Scan>
  )
}

const TABS = [{ id: 'demarrage', label: 'Au démarrage', view: Startup }, { id: 'installees', label: 'Installées', view: Installed }]
export default ({ tab, setTab }) => <Tabs tabs={TABS} value={tab} onChange={setTab} />
