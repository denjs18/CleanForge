import {
  LayoutDashboard, HardDrive, Wrench, Rocket, Zap, Monitor,
  Wifi, Shield, Package, Gamepad2, Copy, Thermometer, Plug,
  Battery, Tv, Clock, ChevronRight,
} from 'lucide-react'
import { useAppMode } from '../contexts/AppModeContext.jsx'

const TABS_MAIN = [
  { id: 'dashboard',   label: 'Tableau de bord', Icon: LayoutDashboard },
  { id: 'storage',     label: 'Stockage',         Icon: HardDrive },
  { id: 'drivers',     label: 'Pilotes',           Icon: Wrench },
  { id: 'startup',     label: 'Démarrage',         Icon: Rocket },
  { id: 'performance', label: 'Performance',       Icon: Zap },
  { id: 'system',      label: 'Système',           Icon: Monitor },
  { id: 'network',     label: 'Réseau',            Icon: Wifi },
  { id: 'security',    label: 'Sécurité',          Icon: Shield },
]

const TABS_ADVANCED = [
  { id: 'apps',        label: 'Applications',     Icon: Package },
  { id: 'gaming',      label: 'Gaming',            Icon: Gamepad2 },
  { id: 'duplicates',  label: 'Doublons',          Icon: Copy },
  { id: 'thermal',     label: 'Thermique',         Icon: Thermometer },
  { id: 'power',       label: 'Alimentation',      Icon: Plug },
  { id: 'battery',     label: 'Batterie',          Icon: Battery },
  { id: 'display',     label: 'Écrans',            Icon: Tv },
  { id: 'scheduler',   label: 'Planificateur',     Icon: Clock },
]

export default function Sidebar({ activeTab, onTabChange, onScanAll, scanning, badges = {} }) {
  const { mode, toggleMode } = useAppMode()
  const isSimple = mode === 'simple'

  return (
    <aside style={{
      width: 220,
      background: 'var(--surface)',
      borderRight: '1px solid var(--border)',
      display: 'flex',
      flexDirection: 'column',
      flexShrink: 0,
      boxShadow: '2px 0 8px rgba(29,39,54,0.04)',
    }}>
      {/* Logo */}
      <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
        <img
          src="./logo-cleanforge.png"
          alt="CleanForge"
          style={{ width: 140, height: 'auto', display: 'block', mixBlendMode: 'multiply' }}
        />
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: '12px 10px', overflowY: 'auto' }}>
        {TABS_MAIN.map(tab => (
          <TabBtn key={tab.id} tab={tab} active={activeTab === tab.id} badge={badges[tab.id]} onClick={onTabChange} />
        ))}

        {!isSimple && (
          <>
            <div style={{ margin: '14px 8px 6px', fontSize: 10, fontWeight: 600, color: 'var(--text-dim)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
              Outils avancés
            </div>
            {TABS_ADVANCED.map(tab => (
              <TabBtn key={tab.id} tab={tab} active={activeTab === tab.id} badge={badges[tab.id]} onClick={onTabChange} />
            ))}
          </>
        )}
      </nav>

      {/* Footer */}
      <div style={{ padding: '10px 10px 14px', borderTop: '1px solid var(--border)' }}>
        {/* Mode toggle */}
        <button
          onClick={toggleMode}
          style={{
            width: '100%', padding: '9px 12px', marginBottom: 8,
            background: isSimple ? 'rgba(31,166,160,0.08)' : 'var(--surface2)',
            border: `1px solid ${isSimple ? 'var(--accent)' : 'var(--border)'}`,
            borderRadius: 'var(--radius)',
            display: 'flex', alignItems: 'center', gap: 8,
          }}
        >
          <span style={{ fontSize: 13 }}>{isSimple ? '✨' : '⚙️'}</span>
          <span style={{ flex: 1, textAlign: 'left', fontSize: 12, fontWeight: 600, color: isSimple ? 'var(--accent)' : 'var(--text-muted)' }}>
            {isSimple ? 'Mode Simplifié' : 'Mode Avancé'}
          </span>
          <span style={{
            width: 28, height: 16, borderRadius: 8, position: 'relative', flexShrink: 0,
            background: isSimple ? 'var(--accent)' : 'var(--border)',
            transition: 'background 0.2s',
          }}>
            <span style={{
              position: 'absolute', top: 2, left: isSimple ? 13 : 2,
              width: 12, height: 12, borderRadius: '50%',
              background: '#fff',
              boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
              transition: 'left 0.2s',
            }} />
          </span>
        </button>

        <button
          onClick={onScanAll}
          disabled={scanning}
          style={{
            width: '100%', padding: '10px',
            background: scanning ? 'var(--surface2)' : 'var(--accent)',
            color: scanning ? 'var(--text-muted)' : '#fff',
            borderRadius: 'var(--radius)', fontWeight: 600, fontSize: 13,
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
          }}
        >
          {scanning
            ? <><SpinIcon /><span>Scan en cours…</span></>
            : <><Zap size={14} strokeWidth={2.5} /><span>Scanner tout</span></>
          }
        </button>
      </div>
    </aside>
  )
}

function TabBtn({ tab, active, badge, onClick }) {
  const { Icon } = tab
  return (
    <button
      onClick={() => onClick(tab.id)}
      style={{
        display: 'flex', alignItems: 'center', gap: 9,
        width: '100%', padding: '8px 10px',
        borderRadius: 'var(--radius)',
        background: active ? 'rgba(31,166,160,0.08)' : 'transparent',
        color: active ? 'var(--accent)' : 'var(--text-muted)',
        fontWeight: active ? 600 : 400, fontSize: 13, marginBottom: 1,
        borderLeft: `3px solid ${active ? 'var(--accent)' : 'transparent'}`,
        transition: 'all 0.15s',
      }}
    >
      <Icon size={16} strokeWidth={active ? 2.2 : 1.8} style={{ flexShrink: 0 }} />
      <span style={{ flex: 1, textAlign: 'left' }}>{tab.label}</span>
      {badge > 0 && (
        <span style={{
          minWidth: 18, height: 18, padding: '0 5px',
          background: badge >= 5 ? 'var(--danger)' : 'var(--warning)',
          color: '#fff', borderRadius: 9,
          fontSize: 10, fontWeight: 700,
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </button>
  )
}

function SpinIcon() {
  return (
    <span style={{
      display: 'inline-block', width: 14, height: 14,
      border: '2px solid var(--border)', borderTop: '2px solid var(--text-muted)',
      borderRadius: '50%', animation: 'spin 0.8s linear infinite', flexShrink: 0,
    }} />
  )
}
