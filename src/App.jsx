import { useState, useCallback } from 'react'
import { AppModeProvider } from './contexts/AppModeContext.jsx'
import Sidebar from './components/Sidebar.jsx'
import DashboardTab from './components/DashboardTab.jsx'
import StorageTab from './components/StorageTab.jsx'
import DriversTab from './components/DriversTab.jsx'
import StartupTab from './components/StartupTab.jsx'
import PerformanceTab from './components/PerformanceTab.jsx'
import SystemTab from './components/SystemTab.jsx'
import NetworkTab from './components/NetworkTab.jsx'
import SecurityTab from './components/SecurityTab.jsx'
import AppsTab from './components/AppsTab.jsx'
import GamingTab from './components/GamingTab.jsx'
import DuplicatesTab from './components/DuplicatesTab.jsx'
import ThermalTab from './components/ThermalTab.jsx'
import PowerTab from './components/PowerTab.jsx'
import BatteryTab from './components/BatteryTab.jsx'
import DisplayTab from './components/DisplayTab.jsx'
import SchedulerTab from './components/SchedulerTab.jsx'
import Toast from './components/Toast.jsx'

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard')
  const [toasts, setToasts] = useState([])
  const [scanning, setScanning] = useState(false)
  const [badges, setBadges] = useState({})

  const addToast = useCallback((message, type = 'success') => {
    const id = Date.now()
    setToasts(prev => [...prev, { id, message, type }])
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 4000)
  }, [])

  const updateBadge = useCallback((tab, count) => {
    setBadges(prev => ({ ...prev, [tab]: count }))
  }, [])

  const handleScanAll = useCallback(async () => {
    setScanning(true)
    addToast('Scan global lancé…', 'info')
    try {
      await window.api.scanAll()
      addToast('Actualisez chaque onglet pour voir les résultats', 'success')
    } catch (e) {
      addToast('Erreur lors du scan', 'error')
    } finally {
      setScanning(false)
    }
  }, [addToast])

  const sharedProps = { addToast }

  return (
    <AppModeProvider>
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden' }}>
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onScanAll={handleScanAll}
        scanning={scanning}
        badges={badges}
      />
      <main style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {activeTab === 'dashboard'    && <DashboardTab    {...sharedProps} onNavigate={setActiveTab} />}
        {activeTab === 'storage'      && <StorageTab      {...sharedProps} onBadgeUpdate={c => updateBadge('storage', c)} />}
        {activeTab === 'drivers'      && <DriversTab      {...sharedProps} onBadgeUpdate={c => updateBadge('drivers', c)} />}
        {activeTab === 'startup'      && <StartupTab      {...sharedProps} onBadgeUpdate={c => updateBadge('startup', c)} />}
        {activeTab === 'performance'  && <PerformanceTab  {...sharedProps} onBadgeUpdate={c => updateBadge('performance', c)} />}
        {activeTab === 'system'       && <SystemTab       {...sharedProps} onBadgeUpdate={c => updateBadge('system', c)} />}
        {activeTab === 'network'      && <NetworkTab      {...sharedProps} onBadgeUpdate={c => updateBadge('network', c)} />}
        {activeTab === 'security'     && <SecurityTab     {...sharedProps} onBadgeUpdate={c => updateBadge('security', c)} />}
        {activeTab === 'apps'         && <AppsTab         {...sharedProps} onBadgeUpdate={c => updateBadge('apps', c)} />}
        {activeTab === 'gaming'       && <GamingTab       {...sharedProps} onBadgeUpdate={c => updateBadge('gaming', c)} />}
        {activeTab === 'duplicates'   && <DuplicatesTab   {...sharedProps} onBadgeUpdate={c => updateBadge('duplicates', c)} />}
        {activeTab === 'thermal'      && <ThermalTab      {...sharedProps} onBadgeUpdate={c => updateBadge('thermal', c)} />}
        {activeTab === 'power'        && <PowerTab        {...sharedProps} onBadgeUpdate={c => updateBadge('power', c)} />}
        {activeTab === 'battery'      && <BatteryTab      {...sharedProps} onBadgeUpdate={c => updateBadge('battery', c)} />}
        {activeTab === 'display'      && <DisplayTab      {...sharedProps} onBadgeUpdate={c => updateBadge('display', c)} />}
        {activeTab === 'scheduler'    && <SchedulerTab    {...sharedProps} onBadgeUpdate={c => updateBadge('scheduler', c)} />}
      </main>
      <div style={{ position: 'fixed', bottom: 24, right: 24, display: 'flex', flexDirection: 'column', gap: 8, zIndex: 999 }}>
        {toasts.map(t => <Toast key={t.id} message={t.message} type={t.type} />)}
      </div>
    </div>
    </AppModeProvider>
  )
}
