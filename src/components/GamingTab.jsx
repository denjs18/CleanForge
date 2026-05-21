import { useState, useEffect, useCallback, useMemo } from 'react'
import { formatBytes } from '../utils/format.js'
import TabLayout from './TabLayout.jsx'
import TipsPanel from './TipsPanel.jsx'
import ScanProgress from './ui/ScanProgress.jsx'
import { useAppMode } from '../contexts/AppModeContext.jsx'

const SCAN_STEPS = [
  { label: 'Recherche de Steam...', from: 0 },
  { label: 'Recherche Epic Games et GOG...', from: 25 },
  { label: 'Analyse des jeux installés...', from: 50 },
  { label: 'Calcul des espaces occupés...', from: 75 },
]

const LAUNCHER_LABELS = { steam: 'Steam', epic: 'Epic Games', gog: 'GOG Galaxy', xbox: 'Xbox', minecraft: 'Minecraft', battlenet: 'Battle.net', ea: 'EA App' }
const LAUNCHER_COLORS = { steam: '#1b2838', epic: '#0078f2', gog: '#5c0a8e', xbox: '#107c10', minecraft: '#5d9e3f', battlenet: '#009ae4', ea: '#e51837' }

export default function GamingTab({ addToast, onBadgeUpdate }) {
  const [games, setGames] = useState([])
  const [loading, setLoading] = useState(false)
  const [scanReady, setScanReady] = useState(false)
  const [summary, setSummary] = useState('')
  const [gamingMode, setGamingMode] = useState(false)
  const [optimizing, setOptimizing] = useState(false)
  const [sortBy, setSortBy] = useState('size')
  const [filter, setFilter] = useState('')

  const scan = useCallback(async () => {
    setLoading(true)
    setScanReady(false)
    setSummary('')
    try {
      const result = await window.api.gamingDetectGames()
      const arr = Array.isArray(result) ? result : []
      setGames(arr)
      const staleGames = arr.filter(g => isOlderThan3Months(g.lastPlayed)).length
      onBadgeUpdate?.(staleGames)
      setSummary(`${arr.length} jeu(x) détecté(s)`)
      setScanReady(true)
    } catch (e) {
      addToast('Erreur détection jeux: ' + e.message, 'error')
      setLoading(false)
    }
  }, [addToast, onBadgeUpdate])

  useEffect(() => { scan() }, [scan])

  const handleGamingMode = async () => {
    if (gamingMode) {
      const ok = await window.api.confirm('Désactiver le Mode Gaming', 'Remettre les paramètres Windows à leur état initial ?')
      if (!ok) return
      setOptimizing(true)
      try {
        await window.api.gamingRestore()
        setGamingMode(false)
        addToast('Mode Gaming désactivé — paramètres restaurés', 'info')
      } catch (e) {
        addToast('Erreur: ' + e.message, 'error')
      } finally {
        setOptimizing(false)
      }
    } else {
      const ok = await window.api.confirm(
        'Activer le Mode Gaming',
        'Cette action va :\n• Passer en mode Haute Performance\n• Fermer les processus inutiles en arrière-plan\n• Désactiver les notifications Windows\n• Désactiver Windows Update temporairement\n• Optimiser les paramètres réseau TCP\n\nContinuer ?'
      )
      if (!ok) return
      setOptimizing(true)
      try {
        await window.api.gamingOptimize()
        setGamingMode(true)
        addToast('Mode Gaming activé !', 'success')
      } catch (e) {
        addToast('Erreur: ' + e.message, 'error')
      } finally {
        setOptimizing(false)
      }
    }
  }

  const totalSize = games.reduce((s, g) => s + (g.size || 0), 0)
  const staleGames = games.filter(g => isOlderThan3Months(g.lastPlayed))

  const displayed = useMemo(() => {
    let list = [...games]
    if (filter) {
      const q = filter.toLowerCase()
      list = list.filter(g => (g.name || '').toLowerCase().includes(q))
    }
    return list.sort((a, b) => {
      if (sortBy === 'size') return (b.size || 0) - (a.size || 0)
      if (sortBy === 'lastPlayed') {
        if (!a.lastPlayed) return 1
        if (!b.lastPlayed) return -1
        return new Date(b.lastPlayed) - new Date(a.lastPlayed)
      }
      return (a.name || '').localeCompare(b.name || '')
    })
  }, [games, filter, sortBy])

  const tips = useMemo(() => {
    if (games.length === 0) return [{
      level: 'info',
      title: 'Aucun jeu détecté',
      body: 'Aucun jeu Steam, Epic Games ou GOG n\'a été trouvé sur ce PC. Si vous avez des jeux installés, vérifiez que les launchers sont dans leurs emplacements par défaut.',
    }]
    const t = []
    if (staleGames.length > 0) t.push({
      level: 'warning',
      title: `${staleGames.length} jeu(x) non joué(s) depuis 3+ mois`,
      body: `Ces jeux occupent ${formatBytes(staleGames.reduce((s, g) => s + (g.size || 0), 0))} et ne semblent plus utilisés. Désinstallez-les via le launcher correspondant pour libérer de l'espace.`,
    })
    if (gamingMode) t.push({
      level: 'critical',
      title: 'Mode Gaming actif',
      body: 'Windows Update est désactivé et les notifications sont coupées. N\'oubliez pas de désactiver le Mode Gaming après votre session.',
    })
    if (!gamingMode) t.push({
      level: 'info',
      title: 'Conseil : Mode Gaming',
      body: 'Le Mode Gaming ferme les processus inutiles, passe en Haute Performance et optimise le réseau pour de meilleures performances en jeu. Activez-le juste avant de jouer.',
    })
    return t
  }, [games, staleGames, gamingMode])

  const { mode } = useAppMode()

  if (mode === 'simple') {
    return (
      <TabLayout title="Gaming" icon="🎮" onRefresh={scan} loading={loading}>
        <div style={{ maxWidth: 560 }}>
          <button
            onClick={handleGamingMode}
            disabled={optimizing}
            style={{
              width: '100%', padding: '16px 24px', marginBottom: 24,
              background: gamingMode ? 'var(--danger)' : 'var(--accent)',
              color: '#fff', borderRadius: 14, fontWeight: 700, fontSize: 16,
              border: 'none', boxShadow: `0 4px 16px rgba(${gamingMode ? '231,111,111' : '31,166,160'},0.35)`,
            }}
          >
            {optimizing ? '⏳ En cours…' : gamingMode ? '🔴 Arrêter la session gaming' : '🎮 Préparer mon PC pour jouer'}
          </button>
          {gamingMode && (
            <div style={{ background: 'rgba(63,174,106,0.08)', border: '1px solid rgba(63,174,106,0.3)', borderRadius: 10, padding: '10px 14px', marginBottom: 20, fontSize: 13, color: 'var(--success)' }}>
              ✅ Mode gaming actif — Windows est optimisé pour jouer
            </div>
          )}
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>
            Tes jeux ({games.length}) — {formatBytes(totalSize)}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {games.map((game, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 10 }}>
                <span style={{ fontSize: 22 }}>🎮</span>
                <span style={{ flex: 1, fontWeight: 600, fontSize: 14 }}>{game.name}</span>
                {game.size > 0 && <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{formatBytes(game.size)}</span>}
              </div>
            ))}
            {games.length === 0 && !loading && (
              <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-dim)', fontSize: 13 }}>Aucun jeu détecté (Steam, Epic Games ou GOG)</div>
            )}
          </div>
        </div>
      </TabLayout>
    )
  }

  return (
    <TabLayout title="Gaming" icon="🎮" onRefresh={scan} loading={loading}>
      {loading && <ScanProgress steps={SCAN_STEPS} ready={scanReady} onDone={() => setLoading(false)} summary={summary} />}
      {!loading && <TipsPanel tips={tips} />}

      {/* Mode Gaming */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 16, padding: '16px 20px',
        background: gamingMode ? 'rgba(34,197,94,0.1)' : 'var(--surface)',
        border: `1px solid ${gamingMode ? 'var(--success)' : 'var(--border)'}`,
        borderRadius: 'var(--radius-lg)', marginBottom: 20,
      }}>
        <span style={{ fontSize: 36 }}>{gamingMode ? '🟢' : '🎮'}</span>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 3 }}>
            {gamingMode ? 'Mode Gaming activé' : 'Mode Gaming'}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
            {gamingMode
              ? 'Haute performance · Notifications coupées · Réseau optimisé'
              : 'Optimise Windows pour les jeux : performances, réseau, processus'
            }
          </div>
        </div>
        <button
          onClick={handleGamingMode}
          disabled={optimizing}
          style={{
            padding: '10px 22px',
            background: gamingMode ? 'var(--danger)' : 'var(--success)',
            color: '#fff',
            borderRadius: 'var(--radius)',
            fontWeight: 700,
            fontSize: 14,
            opacity: optimizing ? 0.6 : 1,
          }}
        >
          {optimizing ? '…' : gamingMode ? 'Désactiver' : 'Activer'}
        </button>
      </div>

      {/* Stats */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <Chip label="Jeux détectés" value={games.length} color="var(--accent)" />
        <Chip label="Espace total" value={formatBytes(totalSize)} color="var(--warning)" />
        {staleGames.length > 0 && (
          <Chip label="Non joués 3+ mois" value={staleGames.length} color="var(--danger)" />
        )}
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, alignItems: 'center' }}>
        <input
          type="text"
          placeholder="Rechercher un jeu…"
          value={filter}
          onChange={e => setFilter(e.target.value)}
          style={{ flex: 1, padding: '7px 12px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', color: 'var(--text)', fontSize: 13, outline: 'none' }}
        />
        <select
          value={sortBy}
          onChange={e => setSortBy(e.target.value)}
          style={{ padding: '7px 10px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', color: 'var(--text)', fontSize: 12 }}
        >
          <option value="size">Par taille</option>
          <option value="lastPlayed">Dernière session</option>
          <option value="name">Par nom</option>
        </select>
      </div>

      {/* Game list */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {displayed.length === 0 && !loading && (
          <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-dim)', fontSize: 13 }}>
            Aucun jeu trouvé
          </div>
        )}
        {displayed.map((game, i) => {
          const stale = isOlderThan3Months(game.lastPlayed)
          return (
            <div key={i} style={{
              display: 'flex', alignItems: 'center', gap: 14, padding: '12px 14px',
              background: 'var(--surface)', border: `1px solid ${stale ? 'rgba(234,179,8,0.3)' : 'var(--border)'}`,
              borderRadius: 'var(--radius)',
            }}>
              <div style={{
                width: 36, height: 36, borderRadius: 8, flexShrink: 0,
                background: LAUNCHER_COLORS[game.launcher] || 'var(--surface2)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18,
              }}>
                🎮
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {game.name}
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-dim)', display: 'flex', gap: 10 }}>
                  <span style={{ padding: '1px 6px', borderRadius: 3, fontSize: 10, fontWeight: 600, background: LAUNCHER_COLORS[game.launcher] || 'var(--surface2)', color: '#fff' }}>
                    {LAUNCHER_LABELS[game.launcher] || game.launcher}
                  </span>
                  {game.lastPlayed && <span>Joué le {formatShortDate(game.lastPlayed)}</span>}
                  {!game.lastPlayed && <span style={{ color: 'var(--text-dim)' }}>Jamais joué</span>}
                </div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                {game.size > 0 && (
                  <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-muted)' }}>
                    {formatBytes(game.size)}
                  </div>
                )}
                {stale && (
                  <div style={{ fontSize: 10, color: 'var(--warning)', fontWeight: 600, marginTop: 2 }}>
                    ⚠ Non joué 3+ mois
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </TabLayout>
  )
}

function isOlderThan3Months(dateStr) {
  if (!dateStr) return false
  const d = new Date(dateStr)
  if (isNaN(d)) return false
  const threeMonthsAgo = new Date()
  threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3)
  return d < threeMonthsAgo
}

function formatShortDate(dateStr) {
  if (!dateStr) return '—'
  const d = new Date(dateStr)
  if (isNaN(d)) return '—'
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' })
}

function Chip({ label, value, color }) {
  return (
    <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '8px 14px', display: 'flex', gap: 8, alignItems: 'center' }}>
      <span style={{ fontSize: 16, fontWeight: 700, color }}>{value}</span>
      <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{label}</span>
    </div>
  )
}
