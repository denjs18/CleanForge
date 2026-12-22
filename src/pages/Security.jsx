import { useState } from 'react'
import { ShieldAlert } from 'lucide-react'
import { act, confirm, useBusy, useScan } from '../store.js'
import { date, dateTime, daysAgo, plural } from '../format.js'
import { ActProgress, Button, Level, List, Notice, OpenWindows, Row, Scan, Section, Tabs } from '../ui.jsx'

const PROFILES = { Domain: 'Réseau d’entreprise', Private: 'Réseau privé', Public: 'Réseau public' }

function Protection() {
  const scan = useScan('security')
  return (
    <Scan scan={scan}>
      {({ antivirus, defender, firewall, uac }) => {
        const other = antivirus.find((a) => a.active)
        const safe = !!other || !!defender?.realtime
        const off = firewall.filter((f) => !f.on)
        return (
          <>
            <Section title="Protection" action={<OpenWindows page="security">Sécurité Windows</OpenWindows>}>
              <List>
                <Row lead={<Level kind={safe ? 'ok' : antivirus.length || defender ? 'bad' : 'info'} />} title="Antivirus" detail={safe ? `${other?.name || 'Microsoft Defender'} protège ce PC.` : antivirus.length || defender ? 'Aucune protection en temps réel. Réactivez-la dans Sécurité Windows.' : 'Windows ne communique pas l’état de l’antivirus.'} />
                {defender?.realtime && <Row lead={<Level kind={defender.signatureAge > 7 ? 'warn' : 'ok'} />} title="Définitions de virus" detail={defender.signatureAge > 3650 ? 'Jamais mises à jour.' : defender.signatureAge ? `Mises à jour il y a ${plural(defender.signatureAge, 'jour', 'jours')}.` : 'Mises à jour aujourd’hui.'} />}
                {defender?.realtime && <Row lead={<Level kind="info" />} title="Dernière analyse antivirus" detail={defender.fullScan || defender.quickScan ? [defender.quickScan && `rapide ${daysAgo(defender.quickScan)}`, defender.fullScan && `complète ${daysAgo(defender.fullScan)}`].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()) : 'Aucune analyse enregistrée.'} />}
                <Row lead={<Level kind={off.length ? 'bad' : firewall.length ? 'ok' : 'info'} />} title="Pare-feu" detail={!firewall.length ? 'État non communiqué par Windows.' : off.length ? `Désactivé pour : ${off.map((f) => PROFILES[f.name] || f.name).join(', ')}.` : 'Actif sur tous les réseaux.'} />
                <Row lead={<Level kind={uac ? 'ok' : 'warn'} />} title="Contrôle de compte" detail={uac ? 'Windows demande votre accord avant une modification importante.' : 'Désactivé : un programme peut modifier Windows sans vous demander.'} />
              </List>
            </Section>
          </>
        )
      }}
    </Scan>
  )
}

function Updates() {
  const scan = useScan('updates')
  return (
    <Scan scan={scan}>
      {({ updates }) => (updates.length ? (
        <Section title={plural(updates.length, 'mise à jour à installer', 'mises à jour à installer')} action={<OpenWindows page="updates">Installer dans Windows Update</OpenWindows>}>
          <List>{updates.map((u) => <Row key={u.title} lead={<Level kind={u.critical ? 'bad' : 'info'} />} title={u.title} value={u.critical ? 'Sécurité' : null} />)}</List>
        </Section>
      ) : <Notice kind="ok" title="Windows est à jour" action={<OpenWindows page="updates">Windows Update</OpenWindows>} />)}
    </Scan>
  )
}

const HEALTH = { 0: ['ok', 'En bon état'], 1: ['bad', 'Signale des erreurs : sauvegardez vos fichiers'], 2: ['bad', 'En panne : sauvegardez vos fichiers dès maintenant'], 5: ['info', 'État inconnu'] }

function Windows() {
  const scan = useScan('system')
  const storage = useScan('storage')
  const busy = useBusy('system.repair')
  const [result, setResult] = useState(null)
  async function repair() {
    if (!await confirm({ title: 'Contrôler les fichiers de Windows ?', text: 'Windows vérifie ses propres fichiers et remplace ceux qui sont abîmés. Comptez de 10 à 30 minutes, pendant lesquelles vous pouvez continuer à travailler.', action: 'Lancer le contrôle' })) return
    setResult(await act('system.repair', {}))
  }
  return (
    <Scan scan={scan}>
      {(d) => (
        <>
          {d.rebootPending && <Notice kind="warn" title="Un redémarrage est attendu">Windows doit redémarrer pour finir une installation.</Notice>}
          <Section title="Fichiers de Windows" hint="À faire si Windows plante, affiche des erreurs ou refuse une mise à jour." action={!busy && <Button icon={ShieldAlert} onClick={repair}>Contrôler et réparer</Button>}>
            <ActProgress name="system.repair" />
            {result && <Notice kind={result.files === 0 ? 'ok' : 'warn'} title={result.files === 0 ? 'Contrôle terminé' : 'Le contrôle signale un problème'}>{result.message}</Notice>}
          </Section>
          <Section title="Disques physiques"><List empty={storage.data ? 'État non communiqué par Windows.' : 'Lecture en cours.'}>{(storage.data?.disks || []).map((k, i) => { const [level, text] = HEALTH[k.health] || HEALTH[5]; return <Row key={i} lead={<Level kind={level} />} title={k.name} detail={text} value={`${{ 3: 'Disque dur', 4: 'SSD' }[k.media] || ''} ${Math.round(k.size / 1e9)} Go`} /> })}</List></Section>
          <Section title="Erreurs des sept derniers jours" hint="Quelques erreurs sont normales. Une source qui revient sans cesse mérite une recherche.">
            <List empty={d.errors ? 'Aucune erreur enregistrée.' : 'Le journal de Windows n’a pas pu être lu.'}>{(d.errors || []).map((e) => <Row key={e.source} title={e.source} detail={e.message} value={`${e.count} fois`} sub={`Dernière le ${dateTime(e.last)}`} />)}</List>
          </Section>
          <Section title="Ce PC"><dl><dt>Windows</dt><dd>{d.os} ({d.build})</dd><dt>Allumé depuis</dt><dd>{date(d.boot)}</dd><dt>Processeur</dt><dd>{d.cpu}</dd><dt>Mémoire</dt><dd>{Math.round(d.ram / 2 ** 30)} Go</dd></dl></Section>
        </>
      )}
    </Scan>
  )
}

const TABS = [{ id: 'protection', label: 'Protection', view: Protection }, { id: 'mises-a-jour', label: 'Mises à jour', view: Updates }, { id: 'windows', label: 'État de Windows', view: Windows }]
export default ({ tab, setTab }) => <Tabs tabs={TABS} value={tab} onChange={setTab} />
