import { useEffect, useMemo, useState } from 'react'
import { ArrowUp, Folder, FolderOpen, Trash2 } from 'lucide-react'
import { act, cancelAct, confirm, pickFolder, runScan, useBusy, useScan } from '../store.js'
import { bytes, date, num, plural } from '../format.js'
import { ActProgress, AdminMark, Button, List, Meter, Notice, Row, Scan, Section, Tabs } from '../ui.jsx'

function Junk() {
  const scan = useScan('storage')
  const busy = useBusy('storage.clean')
  const [picked, setPicked] = useState(null)
  const [result, setResult] = useState(null)
  const items = scan.data?.items || []
  const chosen = picked || new Set(items.filter((i) => !i.optional).map((i) => i.id))
  const toggle = (id) => { const next = new Set(chosen); if (!next.delete(id)) next.add(id); setPicked(next) }
  const list = items.filter((i) => chosen.has(i.id))
  const admin = list.some((i) => i.admin)

  async function clean() {
    setResult(null)
    const r = await act('storage.clean', { ids: list.map((i) => i.id) }, { after: ['storage'] })
    if (r) { setResult(r); setPicked(null) }
  }
  async function emptyBin() {
    const { count, size } = scan.data.bin
    if (await confirm({ title: 'Vider la corbeille ?', text: `${plural(count, 'fichier sera supprimé', 'fichiers seront supprimés')} définitivement (${bytes(size)}).`, action: 'Vider la corbeille', danger: true })) act('storage.empty-bin', {}, { done: (r) => `Corbeille vidée : ${bytes(r.freed)} libérés.`, after: ['storage'] })
  }

  return (
    <Scan scan={scan}>
      {({ volumes, bin }) => (
        <>
          <div className="meters">{volumes.map((v) => { const used = Math.round((100 * (v.size - v.free)) / v.size); return <Meter key={v.id} label={`${v.name || 'Disque'} (${v.id})`} detail={`${bytes(v.free)} libres sur ${bytes(v.size)}`} value={used} level={used >= 95 ? 'bad' : used >= 85 ? 'warn' : ''} /> })}</div>
          {result && (
            <Notice kind={result.freed ? 'ok' : 'info'} title={`${bytes(result.freed)} libérés`}>
              {result.results.filter((r) => r.skipped).map((r) => <span key={r.id} className="line">{r.label} : {r.skipped}</span>)}
              {result.results.some((r) => r.kept) && <span className="line">{plural(result.results.reduce((n, r) => n + r.kept, 0), 'fichier utilisé par un programme a été gardé', 'fichiers utilisés par des programmes ont été gardés')}.</span>}
            </Notice>
          )}
          <Section title="Fichiers inutiles" hint="Vos documents, photos et téléchargements ne sont jamais concernés.">
            <List empty="Rien à nettoyer.">
              {items.map((i) => (
                <Row key={i.id} as="li" lead={<input type="checkbox" id={`j-${i.id}`} checked={chosen.has(i.id)} disabled={!!busy} onChange={() => toggle(i.id)} />}
                  title={<label htmlFor={`j-${i.id}`}>{i.label}</label>} detail={i.hint} sub={i.admin && <AdminMark />} value={i.size == null ? 'Taille inconnue' : bytes(i.size)} />
              ))}
            </List>
            {busy ? <ActProgress name="storage.clean" onCancel={cancelAct} /> : items.length > 0 && (
              <div className="commit">
                <span><strong>{bytes(list.reduce((n, i) => n + (i.size || 0), 0))}</strong> sélectionnés{admin ? '. Windows demandera votre autorisation.' : ''}</span>
                <Button kind="primary" icon={Trash2} disabled={!list.length} onClick={clean}>Nettoyer</Button>
              </div>
            )}
          </Section>
          <Section title="Corbeille"><List><Row title={bin.count ? plural(bin.count, 'fichier', 'fichiers') : 'La corbeille est vide'} value={bin.count ? bytes(bin.size) : null} action={bin.count > 0 && <Button onClick={emptyBin}>Vider</Button>} /></List></Section>
        </>
      )}
    </Scan>
  )
}

function Folders() {
  const scan = useScan('folders', { auto: false })
  const open = (root) => scan.run({ root })
  const choose = async () => { const root = await pickFolder(); if (root) open(root) }
  return (
    <Scan scan={scan} tools={<Button kind="link" icon={FolderOpen} onClick={choose}>Autre dossier</Button>}
      idle={<div className="first"><p>Trouvez quels dossiers prennent le plus de place, puis ouvrez-les pour décider.</p><div className="buttons"><Button kind="primary" onClick={() => open()}>Analyser mon dossier personnel</Button><Button icon={FolderOpen} onClick={choose}>Choisir un dossier</Button></div></div>}>
      {({ root, parent, rows, own }) => {
        const max = rows[0]?.size || 1
        return (
          <Section title={root} action={parent && <Button icon={ArrowUp} onClick={() => open(parent)}>Dossier parent</Button>}>
            <List empty="Aucun sous-dossier.">
              {rows.slice(0, 60).map((r) => (
                <Row key={r.path} lead={<Folder size={18} aria-hidden />} title={<button type="button" className="row-link" onClick={() => open(r.path)}>{r.name}</button>}
                  detail={<span className="share"><i style={{ width: `${Math.max(1, (100 * r.size) / max)}%` }} /></span>} value={bytes(r.size)} action={<Button onClick={() => act('open', { path: r.path })}>Ouvrir</Button>} />
              ))}
              {own > 0 && <Row key="own" title="Fichiers directement dans ce dossier" value={bytes(own)} />}
            </List>
          </Section>
        )
      }}
    </Scan>
  )
}

function Duplicates() {
  const scan = useScan('duplicates', { auto: false })
  const busy = useBusy('duplicates.remove')
  const [picked, setPicked] = useState(new Set())
  const [shown, setShown] = useState(40)
  const groups = scan.data?.groups || []
  useEffect(() => { setPicked(new Set()); setShown(40) }, [scan.data])
  const choose = async () => { const root = await pickFolder(); if (root) scan.run({ root }) }
  const freed = useMemo(() => groups.reduce((n, g) => n + g.size * g.files.filter((f) => picked.has(f.path)).length, 0), [groups, picked])

  function toggle(group, file) {
    const next = new Set(picked)
    if (!next.delete(file.path)) next.add(file.path)
    // Il reste toujours au moins un exemplaire.
    if (group.files.every((f) => next.has(f.path))) next.delete(group.files.find((f) => f !== file).path)
    setPicked(next)
  }
  async function remove() {
    const payload = groups.map((g) => ({ keep: g.files.find((f) => !picked.has(f.path)).path, remove: g.files.filter((f) => picked.has(f.path)).map((f) => f.path) })).filter((g) => g.remove.length)
    if (!await confirm({ title: `Mettre ${plural(picked.size, 'copie', 'copies')} à la corbeille ?`, text: 'Un exemplaire de chaque fichier est gardé. Vous pourrez restaurer les copies depuis la corbeille.', action: 'Mettre à la corbeille' })) return
    const r = await act('duplicates.remove', { groups: payload }, { done: (x) => `${plural(x.removed, 'copie mise', 'copies mises')} à la corbeille.${x.failed.length ? ` ${plural(x.failed.length, 'fichier n’a pas pu être déplacé', 'fichiers n’ont pas pu être déplacés')}.` : ''}` })
    if (r) runScan('duplicates', scan.params)
  }

  return (
    <Scan scan={scan} tools={<Button kind="link" icon={FolderOpen} onClick={choose}>Autre dossier</Button>}
      idle={<div className="first"><p>CleanForge compare le contenu des fichiers, pas seulement leur nom. Les dossiers de Windows et des programmes sont ignorés.</p><Button kind="primary" icon={FolderOpen} onClick={choose}>Choisir un dossier</Button></div>}>
      {({ root, recoverable }) => (
        <Section title={groups.length ? `${plural(groups.length, 'fichier en plusieurs exemplaires', 'fichiers en plusieurs exemplaires')}, ${bytes(recoverable)} récupérables` : 'Aucun doublon'} hint={root}
          action={groups.length > 0 && <Button onClick={() => setPicked(picked.size ? new Set() : new Set(groups.flatMap((g) => g.files.slice(1).map((f) => f.path))))}>{picked.size ? 'Tout désélectionner' : 'Sélectionner les copies'}</Button>}>
          {groups.slice(0, shown).map((g) => (
            <fieldset key={g.files[0].path} className="group">
              <legend>{g.files[0].name}<span>{bytes(g.size)} chacun</span></legend>
              {g.files.map((f) => (
                <label key={f.path}><input type="checkbox" checked={picked.has(f.path)} onChange={() => toggle(g, f)} /><span className="path" title={f.path}>{f.path.startsWith(root) ? f.path.slice(root.length + 1) : f.path}</span><span>{date(f.modified)}</span></label>
              ))}
            </fieldset>
          ))}
          {groups.length > shown && <Button onClick={() => setShown(shown + 100)}>Afficher {num(Math.min(100, groups.length - shown))} de plus</Button>}
          {busy ? <ActProgress name="duplicates.remove" /> : picked.size > 0 && (
            <div className="commit"><span><strong>{bytes(freed)}</strong> en {plural(picked.size, 'copie', 'copies')}</span><Button kind="primary" icon={Trash2} onClick={remove}>Mettre à la corbeille</Button></div>
          )}
        </Section>
      )}
    </Scan>
  )
}

const TABS = [{ id: 'fichiers', label: 'Fichiers inutiles', view: Junk }, { id: 'dossiers', label: 'Gros dossiers', view: Folders }, { id: 'doublons', label: 'Doublons', view: Duplicates }]
export default ({ tab, setTab }) => <Tabs tabs={TABS} value={tab} onChange={setTab} />
