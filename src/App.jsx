import { useEffect, useState } from 'react'
import { AppWindow, CalendarClock, Cpu, Gauge, Gamepad2, HardDrive, ShieldCheck, Trash2 } from 'lucide-react'
import emblem from './assets/emblem.png'
import { act, refreshApp, useStore } from './store.js'
import { Confirm, Toasts } from './ui.jsx'
import Overview from './pages/Overview.jsx'
import Cleaning from './pages/Cleaning.jsx'
import Apps from './pages/Apps.jsx'
import Performance from './pages/Performance.jsx'
import Hardware from './pages/Hardware.jsx'
import Security from './pages/Security.jsx'
import Upkeep from './pages/Upkeep.jsx'

const PAGES = [
  { id: 'bilan', label: 'Bilan', icon: Gauge, view: Overview },
  { id: 'nettoyage', label: 'Nettoyage', icon: Trash2, view: Cleaning, tab: 'fichiers' },
  { id: 'applications', label: 'Applications', icon: AppWindow, view: Apps, tab: 'demarrage' },
  { id: 'performances', label: 'Performances', icon: Cpu, view: Performance, tab: 'programmes' },
  { id: 'materiel', label: 'Matériel', icon: HardDrive, view: Hardware, tab: 'pilotes' },
  { id: 'securite', label: 'Sécurité et Windows', icon: ShieldCheck, view: Security, tab: 'protection' },
  { id: 'entretien', label: 'Entretien', icon: CalendarClock, view: Upkeep, tab: 'planification' },
]
const THEMES = [['system', 'Comme Windows'], ['light', 'Clair'], ['dark', 'Sombre']]

export default function App() {
  const { app, scans } = useStore()
  const [page, setPage] = useState('bilan')
  const [tabs, setTabs] = useState({})
  useEffect(() => { refreshApp() }, [])
  const go = (target, tab) => { setPage(target); if (tab) setTabs((t) => ({ ...t, [target]: tab })); document.querySelector('main')?.scrollTo(0, 0) }
  if (!app) return null
  const current = PAGES.find((p) => p.id === page)
  const report = scans.overview?.data || app.reports[0]
  const counts = {}
  for (const f of report?.findings || []) { const id = f.page === 'systeme' ? 'securite' : f.page; counts[id] = (counts[id] || 0) + 1 }

  return (
    <div className="app">
      <nav aria-label="Rubriques">
        <div className="brand"><img src={emblem} alt="" width="44" height="44" /><span>Clean<b>Forge</b></span></div>
        <ul>
          {PAGES.map(({ id, label, icon: Icon }) => (
            <li key={id}>
              <button type="button" aria-current={id === page ? 'page' : undefined} onClick={() => go(id)}>
                <Icon size={18} aria-hidden /><span>{label}</span>
                {counts[id] > 0 && <span className="count" aria-label={`${counts[id]} à voir`}>{counts[id]}</span>}
              </button>
            </li>
          ))}
        </ul>
        {app.game && <button type="button" className="game-on" onClick={() => go('performances', 'jeu')}><Gamepad2 size={18} aria-hidden /> Mode jeu actif</button>}
        <label className="theme">Apparence
          <select value={app.settings.theme || 'system'} onChange={(e) => act('settings.set', { theme: e.target.value })}>{THEMES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <small>Version {app.version}</small>
      </nav>
      <main>
        <div className="page" key={page}>
          <h1>{page === 'bilan' ? 'Bilan du PC' : current.label}</h1>
          <current.view go={go} tab={tabs[page] || current.tab} setTab={(t) => setTabs((all) => ({ ...all, [page]: t }))} />
        </div>
      </main>
      <Toasts />
      <Confirm />
    </div>
  )
}
