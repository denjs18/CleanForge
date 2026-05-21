import { createContext, useContext, useState, useEffect } from 'react'

const AppModeContext = createContext({ mode: 'advanced', toggleMode: () => {} })

export function AppModeProvider({ children }) {
  const [mode, setMode] = useState('advanced')

  useEffect(() => {
    window.api.settingsGet().then(s => {
      if (s?.mode === 'simple') setMode('simple')
    }).catch(() => {})
  }, [])

  const toggleMode = async () => {
    const next = mode === 'advanced' ? 'simple' : 'advanced'
    setMode(next)
    await window.api.settingsSave({ mode: next }).catch(() => {})
  }

  return (
    <AppModeContext.Provider value={{ mode, toggleMode }}>
      {children}
    </AppModeContext.Provider>
  )
}

export function useAppMode() {
  return useContext(AppModeContext)
}
